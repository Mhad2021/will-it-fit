// The mover's MCP server through AI Connect's own client: found from the bare address of the site by the SDK's
// discovery, connected to, listed and called.

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { discoverMcpServer, McpToolSource, serverOfCard } from '@tensorpass/aiconnect';
import type { McpFetch } from '@tensorpass/aiconnect';
import { memoryLedger } from '../src/desk/ledger.ts';
import { dollars } from '../src/engine/quote.ts';
import { createLoadStore } from '../src/engine/store.ts';
import { NAMES } from '../src/engine/words.ts';
import { createApp } from './app.ts';

const SITE = 'https://mover.test';
const app = createApp({ storage: memoryLedger(), key: randomBytes(32) });
const send: McpFetch = (url, init) => app.fetch(new Request(url, init));
const source = () => new McpToolSource(`${SITE}/api/mcp`, 'test', { fetch: send, announce: false });
const MOVE = {
  items: [{ item: 'sofa', count: 1 }, { item: 'medium_box', count: 60 }], from: 'Dallas', to: 'Austin, TX',
};

test('the SDK finds the server from the site\'s address, and from the page\'s link', async () => {
  const found = await discoverMcpServer({ origin: SITE, fetch: send });
  assert.deepEqual([found?.found, found?.endpoint, found?.cardUrl, found?.title],
    ['catalog', `${SITE}/api/mcp`, `${SITE}/api/mcp/server-card`, 'Will it fit?']);
  const linked = await discoverMcpServer({ origin: SITE, links: [`${SITE}/api/mcp/server-card`], fetch: send });
  assert.deepEqual([linked?.found, linked?.endpoint], ['link', `${SITE}/api/mcp`]);
});

test('the catalog and the card are the documents the specification describes', async () => {
  const read = async (path: string) => {
    const response = await app.fetch(new Request(`${SITE}${path}`));
    assert.deepEqual([response.status, response.headers.get('access-control-allow-origin')], [200, '*']);
    return { type: response.headers.get('content-type'), body: await response.json() as Record<string, unknown> };
  };
  const catalog = await read('/.well-known/ai-catalog.json');
  assert.deepEqual([catalog.type, catalog.body.specVersion], ['application/ai-catalog+json', '1.0']);
  const card = await read('/api/mcp/server-card');
  assert.equal(card.type, 'application/mcp-server-card+json');
  // The limits of the Server Card schema.
  assert.match(String(card.body.name), /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.ok(String(card.body.description).length <= 100);
  assert.equal(card.body.$schema, 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
  // A card for a page on http, as in development, names an address on http, which no https page is given.
  const local = await (await app.fetch(new Request('http://localhost:4710/api/mcp/server-card'))).json();
  assert.equal(serverOfCard(local, 'http://localhost:4710')?.endpoint, 'http://localhost:4710/api/mcp');
  assert.equal(serverOfCard(local, SITE), null);
});

test('both tools are listed as reading only, with strict schemas', async () => {
  const tools = await source().listTools();
  assert.deepEqual(tools.map(({ name, title }) => [name, title]),
    [['estimate_move', 'Estimate a move'], ['list_items', 'List the known items']]);
  assert.ok(tools.every(({ annotations }) => annotations?.readOnlyHint));
  assert.ok(tools.every(({ inputSchema }) => inputSchema.additionalProperties === false));
});

test('an estimate from outside the page is the price of the page', async () => {
  const store = createLoadStore();
  store.add({ items: MOVE.items, custom: [] });
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  const { plan, quote } = store.get();
  const answer = String(await source().callTool('estimate_move', MOVE));
  const full = `${Math.round(plan.fill * 100)}% full`;
  assert.ok(answer.startsWith(`${plan.truck.name}, ${full}, with room for about `), answer);
  assert.ok(answer.includes(`\nTotal ${dollars(quote.totalCents)}.\n`), answer);
  assert.ok(answer.includes('An example price of a made up mover.'));
  const loading = String(await source().callTool('estimate_move', { items: MOVE.items }));
  assert.match(loading, /for the loading alone\. Give both cities to price the trip\./);
});

test('a home too large for any truck says what is left out', async () => {
  const answer = String(await source().callTool('estimate_move', { items: [{ item: 'hot_tub', count: 12 }] }));
  assert.match(answer, /^26 ft truck, .+\nIt does not take everything\. Left out: \d+ × Hot tub, on its side\./);
});

test('every name the page knows is in the list', async () => {
  const lines = String(await source().callTool('list_items', {})).split('\n');
  assert.deepEqual(lines.map((line) => line.split(':')[0]).sort(), [...NAMES].sort());
});

test('a mistake comes back as a tool error that says how to put it right', async () => {
  const wrong: [string, Record<string, unknown>, RegExp][] = [
    ['estimate_move', { ...MOVE, discountPercent: 25 }, /and no `discountPercent`/],
    ['estimate_move', { items: [{ item: 'horse', count: 1 }] }, /"horse": give its size in `custom`/],
    ['estimate_move', {}, /takes 1 to 300 things, and this has 0/],
    ['estimate_move', { ...MOVE, from: 'Atlantis' }, /nearest large city/],
    ['list_items', { q: 'sofa' }, /`list_items` takes nothing/],
    ['hold_truck', {}, /There is no tool hold_truck/],
  ];
  for (const [name, args, message] of wrong) {
    const answer = String(await source().callTool(name, args));
    assert.match(answer, /^Tool error: /);
    assert.match(answer, message);
  }
});

test('the server takes POST alone, survives a body that is not JSON, and caps its size', async () => {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const post = (body: string) => app.fetch(new Request(`${SITE}/api/mcp`, { method: 'POST', headers, body }));
  for (const method of ['GET', 'DELETE']) {
    const response = await app.fetch(new Request(`${SITE}/api/mcp`, { method }));
    assert.deepEqual([response.status, response.headers.get('allow')], [405, 'POST, OPTIONS']);
  }
  const broken = await post('{');
  assert.deepEqual([broken.status, (await broken.json() as { error: { code: number } }).error.code], [400, -32700]);
  assert.equal((await post(`"${'x'.repeat(70_000)}"`)).status, 413);
});
