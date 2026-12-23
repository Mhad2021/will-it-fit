// The office behind a server (server/app.ts), reached over HTTP. The visitor's session goes with each request as a
// bearer token. The answer to a discount is asked for again and again, each time for as long as the server holds the
// request open, until the dispatcher decided.

import { Refusal } from './office.ts';
import type { DeskOutcome, DeskRequest, Office } from './office.ts';

// What the server says of itself, so a static host that answers every address with a page is not taken for a desk.
export const DESK_NAME = 'will-it-fit';

const GREETING_MS = 4_000;
// The least time between two questions about the same request, for a connection that broke, or a proxy that answers at
// once where the server would have held the request open.
const RETRY_MS = 3_000;

const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => {
    clearTimeout(timer);
    reject(signal.reason);
  };
  const timer = setTimeout(() => {
    signal.removeEventListener('abort', stop);
    resolve();
  }, ms);
  signal.addEventListener('abort', stop, { once: true });
});

async function errorOf(response: Response): Promise<Refusal> {
  const body = await response.json().catch(() => null) as { error?: unknown } | null;
  const message = typeof body?.error === 'string' ? body.error : `The mover's server answered ${response.status}.`;
  return new Refusal(response.status, message);
}

export interface HttpOfficeOptions {
  send?: typeof fetch;
  retryMs?: number;
}

interface Sent {
  body?: unknown;
  signal?: AbortSignal;
}

// The office at `base`, or null when no desk answers there.
export async function httpOffice(base: string, options: HttpOfficeOptions = {}): Promise<Office | null> {
  const { send = (...asked) => fetch(...asked), retryMs = RETRY_MS } = options;
  try {
    const greeting = await send(base, { signal: AbortSignal.timeout(GREETING_MS) });
    const { desk } = await greeting.json() as { desk?: unknown };
    if (!greeting.ok || desk !== DESK_NAME) {
      return null;
    }
  } catch {
    return null;
  }

  // Sends one request, such as `POST /quote`, for a visitor.
  const call = async <T>(visitor: string, route: string, { body, signal }: Sent = {}): Promise<T> => {
    const [method, path] = route.split(' ');
    const response = await send(`${base}${path}`, {
      method,
      signal,
      headers: {
        authorization: `Bearer ${visitor}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      throw await errorOf(response);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  };

  const outcome = async (visitor: string, id: string, signal: AbortSignal): Promise<DeskOutcome> => {
    for (;;) {
      signal.throwIfAborted();
      const next = Date.now() + retryMs;
      try {
        const answer = await call<DeskOutcome | { status: 'waiting' }>(visitor, `GET /cosign/${id}`, { signal });
        if (answer.status !== 'waiting') {
          return answer;
        }
      } catch (error) {
        // The server's no is an answer. Anything else is a connection that broke while it waited.
        if (error instanceof Refusal && error.status < 500) {
          throw error;
        }
      }
      signal.throwIfAborted();
      await pause(Math.max(0, next - Date.now()), signal);
    }
  };

  return {
    quote: (visitor, order) => call(visitor, 'POST /quote', { body: order }),
    hold: (visitor, request) => call(visitor, 'POST /holds', { body: request }),
    ask: (visitor, asked) => call(visitor, 'POST /cosign', { body: asked }),
    outcome,
    withdraw: (visitor, id) => call(visitor, `DELETE /cosign/${id}`),
    waiting: async (visitor = '') => (await call<{ requests: DeskRequest[] }>(visitor, 'GET /desk')).requests,
    decide: (id, approve, visitor = '') => call(visitor, `POST /desk/${id}`, { body: { approve } }),
  };
}
