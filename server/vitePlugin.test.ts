// The server inside Vite, over a real socket: what a browser sends arrives as it was sent, and what is not the desk's
// goes on to Vite.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import type { Connect, ViteDevServer } from 'vite';
import { discoverMcpServer, McpToolSource } from '@tensorpass/aiconnect';
import { httpOffice } from '../src/desk/httpOffice.ts';
import { readOrder } from '../src/engine/trip.ts';
import { deskServer } from './vitePlugin.ts';

const SESSION = 'anna-0123456789abcdefghij';

// Vite's server as far as the plugin knows it: a stack of middlewares, with the page at the end.
async function serving(run: (origin: string) => Promise<void>): Promise<void> {
  const stack: Connect.NextHandleFunction[] = [];
  const { configureServer } = deskServer();
  (configureServer as (server: ViteDevServer) => void)(
    { middlewares: { use: (handle: Connect.NextHandleFunction) => stack.push(handle) } } as unknown as ViteDevServer,
  );
  const server = createServer((request, response) => {
    stack[0](request, response, (error?: unknown) => {
      response.writeHead(error ? 500 : 200).end(error ? String(error) : 'the page');
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test('the desk answers over HTTP, and every other address is Vite\'s', async () => {
  await serving(async (origin) => {
    assert.equal(await (await fetch(`${origin}/apiary`)).text(), 'the page');
    assert.equal(await (await fetch(`${origin}/src/app/main.tsx?t=1`)).text(), 'the page');
    const office = (await httpOffice(`${origin}/api`))!;
    const { order } = readOrder({ items: [{ item: 'sofa', count: 1 }], from: 'Dallas', to: 'Austin' }, Date.now());
    const signed = await office.quote(SESSION, order);
    assert.equal(signed.quote.totalCents, 84_250);
    await assert.rejects(office.quote(SESSION, { ...order, items: [{ item: 'horse', count: 1 }] }), /"horse"/);
    const call = { name: 'ask_for_discount', arguments: { percent: 10, reason: 'x' } };
    const { id } = await office.ask(SESSION, { call, order, waitMs: 60_000 });
    // The answer is held open on one connection while the decision comes in on another.
    const outcome = office.outcome(SESSION, id, new AbortController().signal);
    await office.decide(id, false, SESSION);
    assert.deepEqual(await outcome, { status: 'refused' });
  });
});

test('the MCP server is found and called over the socket', async () => {
  await serving(async (origin) => {
    const found = await discoverMcpServer({ origin });
    assert.equal(found?.endpoint, `${origin}/api/mcp`);
    const source = new McpToolSource(found!.endpoint, 'test', { announce: false });
    assert.match(String(await source.callTool('estimate_move', { items: [{ item: 'sofa', count: 1 }] })), /^10 ft truck, /);
  });
});
