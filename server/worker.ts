// The site on Cloudflare: the built page as static assets, and the mover's server in one Durable Object, whose SQLite
// table is the desk's ledger. The object makes its signing key on its first start and keeps it, so a deploy needs no
// secret and no set up: `npm run build && npx wrangler deploy`. `DESK_PIN` is an optional secret (app.ts).
//
// The server runs inside the object rather than in the Worker before it. One object answers one step at a time, so an
// entry is written once even when two requests ask at the same moment, and a request that waits for the dispatcher is
// woken in the process where the answer comes in.

import type { DurableObjectNamespace, DurableObjectState, Fetcher } from '@cloudflare/workers-types';
import type { Ledger } from '../src/desk/office.ts';
import { createApp } from './app.ts';
import type { App } from './app.ts';
import { CATALOG_PATH } from './mcp.ts';
import { sqlLedger } from './sqlLedger.ts';

interface Env {
  ASSETS: Fetcher;
  DESK: DurableObjectNamespace;
  DESK_PIN?: string;
}

const FOREVER = Number.MAX_SAFE_INTEGER;

// The key this object signs with, made once and kept in its own ledger.
async function signingKey(ledger: Ledger): Promise<Uint8Array> {
  const fresh = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  await ledger.enter('key', fresh, FOREVER);
  return Buffer.from(await ledger.read('key') as string, 'base64');
}

export class MoversDesk {
  private readonly app: Promise<App>;

  constructor(state: DurableObjectState, env: Env) {
    const storage = sqlLedger(state.storage.sql, Date.now);
    this.app = signingKey(storage).then((key) => createApp({ storage, key, deskPin: env.DESK_PIN }));
  }

  async fetch(request: Request): Promise<Response> {
    return (await this.app).fetch(request);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const served = pathname === '/api' || pathname.startsWith('/api/') || pathname === CATALOG_PATH;
    const target = served ? env.DESK.get(env.DESK.idFromName('desk')) : env.ASSETS;
    // The Workers types and the DOM's name the same Request and Response apart.
    return (target as unknown as { fetch: typeof fetch }).fetch(request);
  },
};
