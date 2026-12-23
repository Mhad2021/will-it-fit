// The desk as the page uses it, held to one behaviour in both places: over a server, and kept by the page itself.

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import type { CosignRequest } from '@tensorpass/aiconnect';
import { createApp } from '../../server/app.ts';
import { readOrder } from '../engine/trip.ts';
import { connectDesk, deskOver, pageOffice } from './desk.ts';
import type { Desk, DeskRequest } from './desk.ts';
import { httpOffice } from './httpOffice.ts';
import { memoryLedger } from './ledger.ts';

const SESSION = 'anna-0123456789abcdefghij';
const BASE = 'https://mover.test/api';
const ORDER = readOrder({ items: [{ item: 'sofa', count: 2 }], from: 'Dallas', to: 'Austin' }, Date.now()).order;
const DAY = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
const NOWHERE = { read: () => null, write: () => undefined };

const asking = (percent: number): CosignRequest => ({
  call: { id: 'c1', name: 'ask_for_discount', arguments: { percent, reason: 'A cheaper quote' } },
  tool: { name: 'ask_for_discount', description: '', inputSchema: {} }, expiresAt: Date.now() + 60_000,
});
const ticketFor = ({ id, approver }: { id: string; approver: string }) => (
  { id, approver, expiresAt: Date.now() + 60_000 }
);

// A server without a socket. `cut` makes its next answers fail as a lost connection does, and `now` is its own clock.
function serverBehind(now: () => number = Date.now) {
  const app = createApp({ storage: memoryLedger(now), key: randomBytes(32), pollMs: 30, now });
  const state = { cut: 0, asked: [] as string[] };
  const send = (async (url: string, init?: RequestInit) => {
    state.asked.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
    if (state.cut > 0) {
      state.cut -= 1;
      throw new TypeError('Failed to fetch');
    }
    return app.fetch(new Request(url, init));
  }) as typeof fetch;
  return { send, state };
}

const DESKS: Record<Desk['where'], () => Promise<Desk>> = {
  page: async () => deskOver(pageOffice(Date.now, NOWHERE), 'page'),
  server: async () => deskOver((await httpOffice(BASE, { send: serverBehind().send }))!, 'server'),
};

for (const [where, open] of Object.entries(DESKS)) {
  test(`the desk of the ${where} signs a price, holds a truck once and takes no other quote`, async () => {
    const desk = await open();
    desk.welcome(SESSION);
    assert.equal(desk.where, where);
    const signed = await desk.quote(ORDER);
    assert.deepEqual([signed.quote.miles, signed.quote.totalCents], [208, 84_250]);
    assert.deepEqual([signed.truck, signed.leftOut], ['10 ft truck', []]);
    const held = await desk.hold({ token: signed.token, date: DAY, window: 'afternoon' });
    assert.deepEqual([held.date, held.window, held.truck, held.totalCents], [DAY, 'afternoon', '10 ft truck', 84_250]);
    assert.deepEqual(await desk.hold({ token: signed.token, date: DAY, window: 'afternoon' }), held);
    await assert.rejects(desk.hold({ token: 'made up', date: DAY, window: 'morning' }), /did not sign that quote/);
    desk.welcome('ben-0123456789abcdefghijk');
    await assert.rejects(desk.hold({ token: signed.token, date: DAY, window: 'morning' }), /did not sign that quote/);
  });

  test(`the desk of the ${where} shows a request to the dispatcher, and the price follows the approval`, async () => {
    const desk = await open();
    desk.welcome(SESSION);
    const shown: DeskRequest[][] = [];
    const leave = desk.watch((requests) => shown.push(requests));
    const asked = await desk.requestCosign(asking(10), ORDER);
    assert.equal(asked.approver, 'Dana');
    const seen = shown.map((requests) => requests.map(({ percent, truck }) => [percent, truck]));
    assert.deepEqual(seen, [[], [[10, '10 ft truck']]]);
    const outcome = desk.cosignOutcome(ticketFor(asked), new AbortController().signal);
    await desk.decide(asked.id, true);
    const settled = await outcome;
    assert.ok(settled.status === 'approved', settled.status);
    assert.equal(settled.result, 'Dana took 10% off.');
    assert.deepEqual(shown.at(-1), []);
    assert.equal((await desk.quote(ORDER)).quote.discountPercent, 10);
    leave();
    await desk.requestCosign(asking(5), ORDER);
    assert.equal(shown.length, 3);
  });

  test(`the desk of the ${where} takes a request back, and stops waiting when the page leaves`, async () => {
    const desk = await open();
    desk.welcome(SESSION);
    const ticket = ticketFor(await desk.requestCosign(asking(10), ORDER));
    const leaving = new AbortController();
    const waiting = desk.cosignOutcome(ticket, leaving.signal);
    leaving.abort(new DOMException('The page left', 'AbortError'));
    await assert.rejects(waiting, { name: 'AbortError' });
    await desk.withdrawCosign(ticket);
    await assert.rejects(desk.decide(ticket.id, true), /settled already/);
    assert.equal((await desk.quote(ORDER)).quote.discountPercent, 0);
  });
}

test('a visitor whose clock is hours off still gets an answer from the dispatcher', async () => {
  for (const hours of [-9, 9]) {
    const { send } = serverBehind(() => Date.now() + hours * 3_600_000);
    const desk = deskOver((await httpOffice(BASE, { send }))!, 'server');
    desk.welcome(SESSION);
    const asked = await desk.requestCosign(asking(10), ORDER);
    const outcome = desk.cosignOutcome(ticketFor(asked), new AbortController().signal);
    await desk.decide(asked.id, true);
    assert.equal((await outcome).status, 'approved', `${hours} hours`);
  }
});

test('the phone shows the visitor of the moment their own requests and no one else\'s', async () => {
  const desk = deskOver(pageOffice(Date.now, { read: () => null, write: () => undefined }), 'page');
  let shown: DeskRequest[] = [];
  desk.watch((requests) => {
    shown = requests;
  });
  const settle = () => new Promise((resolve) => {
    setTimeout(resolve, 5);
  });
  desk.welcome(SESSION);
  await desk.requestCosign(asking(10), ORDER);
  assert.deepEqual(shown.map(({ percent }) => percent), [10]);
  desk.welcome('ben-0123456789abcdefghijk');
  await settle();
  assert.deepEqual(shown, []);
  await desk.requestCosign(asking(5), ORDER);
  assert.deepEqual(shown.map(({ percent }) => percent), [5]);
  desk.welcome(SESSION);
  await settle();
  assert.deepEqual(shown.map(({ percent }) => percent), [10]);
});

test('the answer of the dispatcher survives long waits and a connection that drops', async () => {
  const { send, state } = serverBehind();
  const desk = deskOver((await httpOffice(BASE, { send, retryMs: 10 }))!, 'server');
  desk.welcome(SESSION);
  const ticket = ticketFor(await desk.requestCosign(asking(10), ORDER));
  state.cut = 2;
  const outcome = desk.cosignOutcome(ticket, new AbortController().signal);
  // The server lets go of the page every 30 ms here, and the page asks again.
  await new Promise((resolve) => {
    setTimeout(resolve, 150);
  });
  await desk.decide(ticket.id, true);
  assert.equal((await outcome).status, 'approved');
  assert.ok(state.asked.filter((asked) => asked === `GET /api/cosign/${ticket.id}`).length >= 4);
});

test('a proxy that never holds a request open is not asked again and again', async () => {
  let asked = 0;
  const send = (async (url: string) => {
    asked += 1;
    return url === BASE ? Response.json({ desk: 'will-it-fit' }) : Response.json({ status: 'waiting', requests: [] });
  }) as typeof fetch;
  const office = (await httpOffice(BASE, { send, retryMs: 40 }))!;
  const leaving = new AbortController();
  const outcome = office.outcome(SESSION, 'r1', leaving.signal);
  setTimeout(() => leaving.abort(new DOMException('The page left', 'AbortError')), 100);
  await assert.rejects(outcome, { name: 'AbortError' });
  assert.ok(asked <= 5, `${asked}`);
});

test('a page without a server, or with something else at its address, keeps the desk itself', async (context) => {
  assert.equal((await connectDesk(null)).where, 'page');
  const answers: [string, () => Promise<Response>][] = [
    ['a static host that serves its page everywhere', async () => new Response('<!doctype html>', { status: 200 })],
    ['a static host with no such file', async () => new Response('Not found', { status: 404 })],
    ['another API', async () => Response.json({ hello: 'world' })],
    ['nothing', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ];
  for (const [what, answer] of answers) {
    context.mock.method(globalThis, 'fetch', answer);
    assert.equal((await connectDesk('/api')).where, 'page', what);
  }
  context.mock.method(globalThis, 'fetch', async () => Response.json({ desk: 'will-it-fit' }));
  assert.equal((await connectDesk('/api')).where, 'server');
});

test('the page\'s own desk still knows a request and a discount after a reload', async () => {
  let text: string | null = null;
  const kept = { read: () => text, write: (next: string) => {
    text = next;
  } };
  const open = () => {
    const desk = deskOver(pageOffice(Date.now, kept), 'page');
    desk.welcome(SESSION);
    return desk;
  };
  const ticket = ticketFor(await open().requestCosign(asking(15), ORDER));
  await open().decide(ticket.id, true);
  assert.equal((await open().cosignOutcome(ticket, new AbortController().signal)).status, 'approved');
  assert.equal((await open().quote(ORDER)).quote.discountPercent, 15);
});
