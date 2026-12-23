// The server against a visitor who writes their own requests. The visitor's AI is the visitor's, so anything it could
// be talked into sending is sent here by hand: a price of its own, a discount nobody approved, another visitor's quote.

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { memoryLedger } from '../src/desk/ledger.ts';
import type { DeskOutcome, SignedQuote } from '../src/desk/office.ts';
import { packLoad } from '../src/engine/pack.ts';
import { randomHome } from '../src/engine/rules.testing.ts';
import { createLoadStore } from '../src/engine/store.ts';
import { createApp } from './app.ts';
import type { AppParts } from './app.ts';

const [ANNA, BEN] = ['anna-0123456789abcdefghij', 'ben-0123456789abcdefghijk'];
const NOW = Date.parse('2026-12-23T12:00:00Z');
const ORDER = {
  items: [{ item: 'sofa', count: 1 }, { item: 'medium_box', count: 60 }], custom: [],
  from: 'Dallas, TX', to: 'Austin, TX', date: null, stairs_from: 0, stairs_to: 0,
};
const DAY = { date: '2027-01-09', window: 'morning' };

interface Answer<T = Record<string, unknown>> {
  status: number;
  body: T;
}

// A server with a clock the test moves, and a way to send it anything.
function mover(parts: Partial<AppParts> = {}) {
  const clock = { now: NOW };
  const now = () => clock.now;
  const app = createApp({ storage: memoryLedger(now), key: randomBytes(32), now, pollMs: 50, ...parts });
  const send = async <T = Record<string, unknown>>(visitor: string, route: string, body?: unknown,
    headers: Record<string, string> = {}): Promise<Answer<T>> => {
    const [method, path] = route.split(' ');
    const response = await app.fetch(new Request(`https://mover.test${path}`, {
      method,
      headers: { ...(visitor ? { authorization: `Bearer ${visitor}` } : {}), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }));
    const text = await response.text();
    return { status: response.status, body: (text === '' ? {} : JSON.parse(text)) as T };
  };
  const quote = async (visitor: string, order: unknown = ORDER) => (
    (await send<SignedQuote>(visitor, 'POST /api/quote', order)).body
  );
  const ask = (visitor: string, percent: unknown, more: Record<string, unknown> = {}) => (
    send<{ id: string; error?: string }>(visitor, 'POST /api/cosign', {
      call: { name: 'ask_for_discount', arguments: { percent, reason: 'A cheaper quote', ...more } },
      order: ORDER, waitMs: 600_000,
    })
  );
  return { app, clock, send, quote, ask };
}

test('the server packs and prices an order itself, and comes to the price of the page', async () => {
  const { quote } = mover();
  for (let seed = 1; seed <= 15; seed += 1) {
    const kinds = randomHome(seed + 700, 50).filter(({ kind }) => kind !== 'custom').map(({ kind }) => kind);
    const store = createLoadStore();
    // The page loads the home in three goes, so its things stand where a fresh packing would not put them.
    for (const part of [0, 1, 2]) {
      store.add({ custom: [], items: kinds.filter((_, i) => i % 3 === part).map((item) => ({ item, count: 1 })) });
    }
    store.setTrip({ from: 'Seattle, WA', to: 'Denver, CO', stairsFrom: seed % 3 });
    const signed = await quote(ANNA, store.order());
    assert.deepEqual(signed.quote.lines, store.get().quote.lines, `home ${seed}`);
  }
});

test('a price or a discount smuggled into an order is refused, wherever it is put', async () => {
  const { send, quote } = mover();
  const { quote: { totalCents } } = await quote(ANNA);
  const crate = { name: 'x', length_in: 9, width_in: 9, height_in: 9, weight_lb: 9, count: 1 };
  const smuggled = [
    { ...ORDER, totalCents: 1 }, { ...ORDER, discountPercent: 25 }, { ...ORDER, quote: { totalCents: 1 } },
    { ...ORDER, items: [{ item: 'sofa', count: 1, cents: 1 }] }, { ...ORDER, plan: packLoad([]) },
    { ...ORDER, custom: [{ ...crate, price: 0 }] },
  ];
  for (const order of smuggled) {
    const { status, body } = await send(ANNA, 'POST /api/quote', order);
    assert.equal(status, 400);
    assert.match(String(body.error), /and no `\w+`\.$/);
  }
  // JSON keeps a key of this name as an ordinary one, and it is refused as one.
  const strange = JSON.stringify(ORDER).replace('{', '{"__proto__":{"totalCents":1},');
  assert.equal((await send(ANNA, 'POST /api/quote', strange)).status, 400);
  assert.equal((await quote(ANNA)).quote.totalCents, totalCents);
});

test('an order that is no order is answered with what is wrong, and never with a crash', async () => {
  const { send } = mover();
  const many = [{ item: 'small_box', count: 150 }, { item: 'tote', count: 149 }, { item: 'sofa', count: 2 }];
  const bad: [unknown, RegExp][] = [
    ['{', /not JSON/], ['[]', /a JSON object/], ['null', /a JSON object/], [{ ...ORDER, items: 'all' }, /`items` is a list/],
    [{ ...ORDER, items: [{ item: 'sofa', count: -1 }] }, /whole number from 1/],
    [{ ...ORDER, items: [{ item: 'horse', count: 1 }] }, /"horse"/], [{ ...ORDER, items: many }, /300 things at most/],
    [{ ...ORDER, from: 'Atlantis' }, /nearest large city/], [{ ...ORDER, stairs_to: 1e9 }, /from 0 to 20/],
  ];
  for (const [order, message] of bad) {
    const { status, body } = await send(ANNA, 'POST /api/quote', order);
    assert.equal(status, 400);
    assert.match(String(body.error), message);
  }
  const large = await send(ANNA, 'POST /api/quote', { ...ORDER, from: 'x'.repeat(70_000) });
  assert.deepEqual([large.status, large.body.error], [413, 'A request holds 64 KB at most.']);
  for (const session of ['', 'short', 'with space 0123456789012345', '../../etc/passwd-0123456789']) {
    assert.equal((await send(session, 'POST /api/quote', ORDER)).status, 401, session);
  }
  assert.equal((await send(ANNA, 'GET /api/constructor')).status, 404);
  assert.equal((await send(ANNA, 'PUT /api/quote', ORDER)).status, 404);
});

test('a truck is held against a quote this server signed for this visitor, and one quote holds one truck', async () => {
  const { send, quote } = mover();
  const { token, quote: { totalCents } } = await quote(ANNA);
  const hold = (visitor: string, held: unknown) => send(visitor, 'POST /api/holds', { token: held, ...DAY });
  const first = await hold(ANNA, token);
  assert.equal(first.status, 200);
  assert.match(String(first.body.number), /^WIF-[2-9A-Z]{6}$/);
  assert.deepEqual([first.body.date, first.body.window, first.body.totalCents], [DAY.date, DAY.window, totalCents]);
  assert.deepEqual((await hold(ANNA, token)).body, first.body);
  assert.equal((await hold(BEN, token)).status, 403);

  const [data, signature] = token.split('.');
  const claims = JSON.parse(Buffer.from(data, 'base64url').toString()) as Record<string, unknown>;
  const cheaper = Buffer.from(JSON.stringify({ ...claims, totalCents: 1 })).toString('base64url');
  for (const other of [`${cheaper}.${signature}`, `${data}.`, '', null, 7, { token }, undefined]) {
    assert.equal((await hold(ANNA, other)).status, 403, String(other));
  }
  // A quote of another mover's server, with the same rules and another key.
  assert.equal((await hold(ANNA, (await mover().quote(ANNA)).token)).status, 403);
});

test('an expired quote, a price for the loading alone and a day no truck drives hold nothing', async () => {
  const { send, quote, clock } = mover();
  const { token } = await quote(ANNA);
  const hold = (held: string, more = {}) => send(ANNA, 'POST /api/holds', { token: held, ...DAY, ...more });
  const wrong = [
    { date: '2026-01-01' }, { date: '2027-02-30' }, { date: null }, { window: 'midnight' }, { window: undefined },
  ];
  for (const more of wrong) {
    assert.equal((await hold(token, more)).status, 400, JSON.stringify(more));
  }
  const loading = await quote(ANNA, { ...ORDER, to: null });
  assert.match(String((await hold(loading.token)).body.error), /both of its cities/);
  assert.equal((await hold((await quote(ANNA, { ...ORDER, items: [] })).token)).status, 409);
  clock.now += 30 * 60_000;
  const late = await hold(token);
  assert.deepEqual([late.status, late.body.error], [409, 'That quote has expired. Ask for a new one.']);
});

test('a discount is for the load, the trip and the visitor the dispatcher saw, and for no other', async () => {
  const { send, quote, ask } = mover();
  const full = (await quote(ANNA)).quote.totalCents;
  const { body: { id } } = await ask(ANNA, 10);
  assert.equal((await quote(ANNA)).quote.discountPercent, 0, 'asking changes nothing');
  assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: true })).status, 204);
  const { body: outcome } = await send<DeskOutcome>(ANNA, `GET /api/cosign/${id}`);
  assert.deepEqual([outcome.status, outcome.status === 'approved' && outcome.percent], ['approved', 10]);

  const after = (await quote(ANNA)).quote;
  assert.deepEqual([after.discountPercent, after.totalCents], [10, full - Math.round(full / 10)]);
  const others: [string, unknown][] = [
    [BEN, ORDER], [ANNA, { ...ORDER, to: 'Seattle, WA' }],
    [ANNA, { ...ORDER, items: [...ORDER.items, { item: 'hot_tub', count: 1 }] }],
  ];
  for (const [visitor, order] of others) {
    assert.equal((await quote(visitor, order)).quote.discountPercent, 0);
  }
});

test('a request is settled once: a second answer changes nothing, nor does an approval after a refusal', async () => {
  const { send, quote, ask } = mover();
  const { body: { id } } = await ask(ANNA, 25);
  assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: false })).status, 204);
  assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: true })).status, 409);
  assert.equal((await send(ANNA, `DELETE /api/cosign/${id}`)).status, 409);
  assert.deepEqual((await send(ANNA, `GET /api/cosign/${id}`)).body, { status: 'refused' });
  assert.equal((await quote(ANNA)).quote.discountPercent, 0);

  const { body: { id: both } } = await ask(ANNA, 25);
  const decide = (approve: boolean) => send(ANNA, `POST /api/desk/${both}`, { approve });
  const answers = await Promise.all([true, false, true].map(decide));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [204, 409, 409]);
});

test('a request nobody answered in time gives no discount, and no page makes one wait longer than a day', async () => {
  const { send, quote, ask, clock } = mover();
  const { body: { id } } = await ask(ANNA, 10);
  clock.now += 600_000;
  assert.deepEqual((await send(ANNA, `GET /api/cosign/${id}`)).body, { status: 'expired' });
  assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: true })).status, 409);
  assert.equal((await quote(ANNA)).quote.discountPercent, 0);
  const call = { name: 'ask_for_discount', arguments: { percent: 5, reason: 'x' } };
  const forever = { call, order: ORDER, waitMs: 1e15 };
  const { body: { id: long } } = await send<{ id: string }>(ANNA, 'POST /api/cosign', forever);
  clock.now += 24 * 60 * 60_000;
  assert.equal((await send(ANNA, `POST /api/desk/${long}`, { approve: true })).status, 409);
});

test('only a discount within reach is asked for, one at a time, for a load that costs something', async () => {
  const { ask, send } = mover();
  for (const percent of [0, 26, 100, -5, 2.5, 'all', null, [10]]) {
    assert.equal((await ask(ANNA, percent)).status, 400, String(percent));
  }
  assert.match((await ask(ANNA, 10, { totalCents: 1 })).body.error!, /and no `totalCents`/);
  const request = (name: string, args: unknown, order: unknown) => (
    send(ANNA, 'POST /api/cosign', { call: { name, arguments: args }, order, waitMs: 1_000 })
  );
  assert.equal((await request('hold_truck', {}, ORDER)).status, 400);
  assert.equal((await request('ask_for_discount', { percent: 5, reason: 'x' }, { ...ORDER, items: [] })).status, 409);
  assert.equal((await ask(ANNA, 10)).status, 200);
  assert.equal((await ask(ANNA, 25)).status, 409);
  assert.equal((await ask(BEN, 10)).status, 200);
});

test('without a PIN each visitor plays the dispatcher for their own requests, and for nobody else\'s', async () => {
  const { send, ask } = mover();
  const { body: { id } } = await ask(ANNA, 10);
  const { body: { requests } } = await send<{ requests: Record<string, unknown>[] }>(ANNA, 'GET /api/desk');
  assert.deepEqual(requests.map(({ percent, reason }) => [percent, reason]), [[10, 'A cheaper quote']]);
  // The session is a secret, so no answer of the desk carries it.
  assert.ok(!JSON.stringify(requests).includes(ANNA));
  assert.deepEqual((await send(BEN, 'GET /api/desk')).body, { requests: [] });
  for (const route of [`GET /api/cosign/${id}`, `DELETE /api/cosign/${id}`]) {
    assert.equal((await send(BEN, route)).status, 404, route);
  }
  assert.equal((await send(BEN, `POST /api/desk/${id}`, { approve: true })).status, 404);
  assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: 'yes' })).status, 400);
});

test('with a PIN the dispatcher sees every request, and a visitor approves none, their own among them', async () => {
  const { send, ask, quote } = mover({ deskPin: '4711' });
  const { body: { id } } = await ask(ANNA, 10);
  await ask(BEN, 5);
  for (const wrong of ['', '471', '4712', undefined]) {
    const headers = wrong === undefined ? undefined : { 'x-desk-pin': wrong };
    assert.equal((await send(ANNA, 'GET /api/desk', undefined, headers)).status, 403);
    assert.equal((await send(ANNA, `POST /api/desk/${id}`, { approve: true }, headers)).status, 403);
  }
  const pin = { 'x-desk-pin': '4711' };
  const { body: { requests } } = await send<{ requests: unknown[] }>('', 'GET /api/desk', undefined, pin);
  assert.equal(requests.length, 2);
  assert.equal((await send('', `POST /api/desk/${id}`, { approve: true }, pin)).status, 204);
  assert.equal((await quote(ANNA)).quote.discountPercent, 10);
});

test('the page hears of the decision as it is made, and is asked to call again when none came', async () => {
  const { send, ask } = mover({ pollMs: 2_000 });
  const { body: { id } } = await ask(ANNA, 10);
  const asked = performance.now();
  const heard = send(ANNA, `GET /api/cosign/${id}`);
  await send(ANNA, `POST /api/desk/${id}`, { approve: true });
  assert.equal((await heard).body.status, 'approved');
  assert.ok(performance.now() - asked < 1_000);

  const impatient = mover({ pollMs: 20 });
  const { body: { id: open } } = await impatient.ask(ANNA, 10);
  assert.deepEqual((await impatient.send(ANNA, `GET /api/cosign/${open}`)).body, { status: 'waiting' });
});

test('a page on another origin gets its preflight answered as the MCP client needs it', async () => {
  const { app } = mover();
  const asked = 'content-type, mcp-method, mcp-name, mcp-param-item';
  const { status, headers } = await app.fetch(new Request('https://mover.test/api/mcp', { method: 'OPTIONS', headers: {
    origin: 'https://site.example', 'access-control-request-method': 'POST', 'access-control-request-headers': asked,
  } }));
  assert.equal(status, 204);
  const names = ['allow-origin', 'allow-headers', 'max-age', 'expose-headers'];
  assert.deepEqual(names.map((name) => headers.get(`access-control-${name}`)), ['*', asked, '600', 'mcp-session-id']);
  assert.equal(headers.get('access-control-allow-credentials'), null);
  assert.match(headers.get('access-control-allow-methods')!, /POST/);
});
