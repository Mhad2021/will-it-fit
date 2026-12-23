// The mover's server as one function from a Request to a Response, so it runs in a Worker, in `vite dev` and in the
// tests without a socket. It serves the desk (src/desk/office.ts) under /api and the mover's MCP server at /api/mcp.
//
// The visitor's AI belongs to the visitor, so this server trusts it as much as it trusts the visitor. It takes what is
// moved and where, packs and prices that itself, and signs the result. A visitor is a random session the page made up,
// sent as a bearer token: the browser adds nothing to a request on its own, no cookie and no login, so a page on any
// origin may call this server and can do no more than a visitor can.

import { timingSafeEqual } from 'node:crypto';
import { DESK_NAME } from '../src/desk/httpOffice.ts';
import { MoversOffice, Refusal } from '../src/desk/office.ts';
import type { Asked, HoldRequest, Ledger, Office } from '../src/desk/office.ts';
import type { Order } from '../src/engine/trip.ts';
import { isRecord } from '../src/engine/wanted.ts';
import { answerMcp, discoveryDocument, MCP_PATH } from './mcp.ts';
import { discountPermits, quoteSeal } from './seal.ts';

const MOST_BYTES = 64 * 1024;
// How long the answer to a waiting request is held open. The page then asks again.
const POLL_MS = 25_000;
const SESSION = /^Bearer ([\w-]{20,64})$/;

export interface AppParts {
  storage: Ledger;
  // At least 32 random bytes that only this server holds.
  key: Uint8Array;
  now?: () => number;
  // With a PIN, the dispatcher who sends it sees and decides every visitor's requests, and nobody else decides any.
  // Without one, as in the demo, each visitor plays the dispatcher for their own requests alone.
  deskPin?: string;
  pollMs?: number;
}

export interface App {
  fetch(request: Request): Promise<Response>;
}

interface Call {
  request: Request;
  office: Office;
  // What the route's `:id` holds.
  id: string;
  pin: string | undefined;
  pollMs: number;
}

// The headers a browser on another origin needs, as AI Connect's README asks for them.
const OPEN = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'mcp-session-id' };

function preflight(request: Request): Response {
  const asked = request.headers.get('access-control-request-headers');
  return new Response(null, {
    status: 204,
    headers: {
      ...OPEN, 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-max-age': '600',
      // The MCP client adds a header per argument, so the headers are allowed as the preflight names them.
      ...(asked ? { 'access-control-allow-headers': asked } : {}),
    },
  });
}

function json(status: number, value: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    status, headers: { ...OPEN, 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}

// The body as text, dropped once it passes the limit, whatever length its header claims.
async function textOf(request: Request): Promise<string> {
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for await (const chunk of (request.body ?? new Blob([]).stream()) as unknown as AsyncIterable<Uint8Array>) {
    bytes += chunk.byteLength;
    if (bytes > MOST_BYTES) {
      throw new Refusal(413, `A request holds ${MOST_BYTES / 1024} KB at most.`);
    }
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function bodyOf<T>(request: Request): Promise<T> {
  let body: unknown;
  try {
    body = JSON.parse(await textOf(request));
  } catch (error) {
    throw error instanceof Refusal ? error : new Refusal(400, 'The body is not JSON.');
  }
  if (!isRecord(body)) {
    throw new Refusal(400, 'The body is a JSON object.');
  }
  return body as T;
}

function visitorOf(request: Request): string {
  const session = SESSION.exec(request.headers.get('authorization') ?? '')?.[1];
  if (session === undefined) {
    throw new Refusal(401, 'Send the visitor\'s session as `Authorization: Bearer`.');
  }
  return session;
}

function sameText(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

// Whose requests the caller may see and decide: every one with the PIN, and without a PIN the caller's own.
function deskOf({ request, pin }: Call): string | undefined {
  if (pin === undefined) {
    return visitorOf(request);
  }
  if (!sameText(request.headers.get('x-desk-pin') ?? '', pin)) {
    throw new Refusal(403, 'The dispatcher\'s PIN is missing or wrong.');
  }
  return undefined;
}

async function outcomeOf({ request, office, id, pollMs }: Call): Promise<unknown> {
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(pollMs)]);
  try {
    return await office.outcome(visitorOf(request), id, signal);
  } catch (error) {
    if (signal.aborted) {
      return { status: 'waiting' };
    }
    throw error;
  }
}

// Each route answers with the value it sends as JSON, or with nothing for a 204.
const ROUTES: Record<string, (call: Call) => Promise<unknown>> = {
  'GET /api': async () => ({ desk: DESK_NAME }),
  'POST /api/quote': async ({ request, office }) => office.quote(visitorOf(request), await bodyOf<Order>(request)),
  'POST /api/holds': async ({ request, office }) => office.hold(visitorOf(request), await bodyOf<HoldRequest>(request)),
  'POST /api/cosign': async ({ request, office }) => office.ask(visitorOf(request), await bodyOf<Asked>(request)),
  'GET /api/cosign/:id': outcomeOf,
  'DELETE /api/cosign/:id': async ({ request, office, id }) => office.withdraw(visitorOf(request), id),
  'GET /api/desk': async (call) => ({ requests: await call.office.waiting(deskOf(call)) }),
  'POST /api/desk/:id': async (call) => {
    const { approve } = await bodyOf<{ approve?: unknown }>(call.request);
    if (typeof approve !== 'boolean') {
      throw new Refusal(400, '`approve` is true or false.');
    }
    return call.office.decide(call.id, approve, deskOf(call));
  },
};

// The route of a path, with the id the last part holds under /api/cosign and /api/desk.
function routeOf(method: string, path: string): { name: string; id: string } {
  const [, parent, id] = /^(\/api\/(?:cosign|desk))\/([\w-]{1,64})$/.exec(path) ?? [];
  return parent === undefined ? { name: `${method} ${path}`, id: '' } : { name: `${method} ${parent}/:id`, id };
}

async function mcp(request: Request, now: () => number): Promise<Response> {
  if (request.method !== 'POST') {
    return json(405, { error: 'This MCP server is stateless and takes POST alone.' }, { allow: 'POST, OPTIONS' });
  }
  // Read here, so the limit holds for this route as well. The transport answers a body that is not JSON.
  const body = await textOf(request);
  const answer = await answerMcp(new Request(request.url, { method: 'POST', headers: request.headers, body }), now);
  Object.entries(OPEN).forEach(([name, value]) => answer.headers.set(name, value));
  return answer;
}

export function createApp({ storage, key, now = Date.now, deskPin, pollMs = POLL_MS }: AppParts): App {
  const office = new MoversOffice({
    ledger: storage, seal: quoteSeal(key), permits: discountPermits(key, storage, now), now,
  });
  // An empty PIN, as an unset variable often reads, is no PIN.
  const pin = deskPin || undefined;

  const answer = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/(.)\/$/, '$1');
    if (request.method === 'OPTIONS') {
      return preflight(request);
    }
    const document = discoveryDocument(url);
    if (document && request.method === 'GET') {
      return json(200, document.body, { 'content-type': document.type, 'cache-control': 'public, max-age=3600' });
    }
    if (path === MCP_PATH) {
      return mcp(request, now);
    }
    const { name, id } = routeOf(request.method, path);
    const route = Object.hasOwn(ROUTES, name) ? ROUTES[name] : undefined;
    if (!route) {
      throw new Refusal(404, 'There is nothing at this address.');
    }
    const value = await route({ request, office, id, pin, pollMs });
    return value === undefined ? new Response(null, { status: 204, headers: OPEN }) : json(200, value);
  };

  return {
    fetch: async (request) => {
      try {
        return await answer(request);
      } catch (error) {
        if (error instanceof Refusal) {
          return json(error.status, { error: error.message });
        }
        console.error(error);
        return json(500, { error: 'The desk could not answer.' });
      }
    },
  };
}
