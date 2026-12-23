// The mover's server inside `vite dev` and `vite preview`, with a ledger in memory and a key that lasts as long as the
// process, so the page talks to the same server on a laptop as on Cloudflare. `DESK_PIN` in the environment asks for a
// PIN here too.

import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { Connect, Plugin } from 'vite';
import { memoryLedger } from '../src/desk/ledger.ts';
import { createApp } from './app.ts';
import { CATALOG_PATH } from './mcp.ts';

function requestOf(incoming: IncomingMessage, signal: AbortSignal): Request {
  const { method = 'GET', headers, url = '/' } = incoming;
  const hasBody = method !== 'GET' && method !== 'HEAD';
  return new Request(new URL(url, `http://${headers.host ?? 'localhost'}`), {
    method,
    signal,
    headers: Object.entries(headers).flatMap(([name, value]) => (
      value === undefined ? [] : [[name, Array.isArray(value) ? value.join(', ') : value] as [string, string]]
    )),
    ...(hasBody ? { body: Readable.toWeb(incoming) as ReadableStream, duplex: 'half' } : {}),
  } as RequestInit);
}

async function send(answer: Response, response: ServerResponse): Promise<void> {
  response.writeHead(answer.status, Object.fromEntries(answer.headers));
  for await (const chunk of (answer.body ?? []) as AsyncIterable<Uint8Array>) {
    response.write(chunk);
  }
  response.end();
}

export function deskServer(): Plugin {
  const app = createApp({ storage: memoryLedger(), key: randomBytes(32), deskPin: process.env.DESK_PIN });
  const serve: Connect.NextHandleFunction = (incoming, response, next) => {
    const path = (incoming.url ?? '').split('?')[0];
    if (path !== '/api' && !path.startsWith('/api/') && path !== CATALOG_PATH) {
      next();
      return;
    }
    const gone = new AbortController();
    response.on('close', () => gone.abort());
    app.fetch(requestOf(incoming, gone.signal)).then((answer) => send(answer, response)).catch(next);
  };
  return {
    name: 'will-it-fit-desk',
    configureServer: ({ middlewares }) => {
      middlewares.use(serve);
    },
    configurePreviewServer: ({ middlewares }) => {
      middlewares.use(serve);
    },
  };
}
