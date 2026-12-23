// What the server signs, against someone who holds a signed thing and wants another one.

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { ApprovalTokenError } from '@tensorpass/aiconnect/approval-token';
import { memoryLedger } from '../src/desk/ledger.ts';
import type { DiscountCall, QuoteClaims } from '../src/desk/office.ts';
import { discountPermits, quoteSeal } from './seal.ts';

const KEY = randomBytes(32);
const CLAIMS: QuoteClaims = {
  id: 'q1', visitor: 'anna', truck: '15 ft truck', totalCents: 90_000, miles: 208, expiresAt: 5_000,
};
const asking = (percent: number): DiscountCall => (
  { name: 'ask_for_discount', arguments: { percent, reason: 'A cheaper quote' } }
);

test('a sealed quote opens as it was, with this key alone', async () => {
  const token = await quoteSeal(KEY).sign(CLAIMS);
  assert.deepEqual(await quoteSeal(KEY).open(token), CLAIMS);
  assert.equal(await quoteSeal(randomBytes(32)).open(token), null);
});

test('a quote with one word changed, cut, or signed by nobody does not open', async () => {
  const seal = quoteSeal(KEY);
  const token = await seal.sign(CLAIMS);
  const [data, signature] = token.split('.');
  const cheaper = Buffer.from(JSON.stringify({ ...CLAIMS, totalCents: 1 })).toString('base64url');
  const forged = [
    `${cheaper}.${signature}`, `${data}.`, data, `.${signature}`, '', '.', '..', `${data}.${signature}.${signature}`,
    `${data}.${signature.slice(0, -4)}`, `${data.slice(0, -2)}.${signature}`, `${'a'.repeat(5_000)}.${signature}`,
  ];
  for (const other of forged) {
    assert.equal(await seal.open(other), null, other.slice(0, 40));
  }
});

// The reason AI Connect's verifier gives for refusing a permit.
const refused = (reason: string) => (error: unknown) => error instanceof ApprovalTokenError && error.reason === reason;

test('an approval of 10% cannot be spent on 25%, by another visitor, twice, late, or with another key', async () => {
  let now = 1_000;
  const ledger = memoryLedger(() => now);
  const permits = discountPermits(KEY, ledger, () => now);
  const permit = permits.issue('anna', asking(10));
  await assert.rejects(permits.spend(permit, 'anna', asking(25)), refused('arguments'));
  await assert.rejects(permits.spend(permit, 'ben', asking(10)), refused('visitor'));
  await assert.rejects(permits.spend(permit, 'anna', { ...asking(10), name: 'hold_truck' }), refused('tool'));
  const otherKey = discountPermits(randomBytes(32), ledger, () => now);
  await assert.rejects(otherKey.spend(permit, 'anna', asking(10)), refused('signature'));
  // None of those spent it: the right call still goes through, once.
  await permits.spend(permit, 'anna', asking(10));
  await assert.rejects(permits.spend(permit, 'anna', asking(10)), refused('replayed'));
  const late = permits.issue('anna', asking(10));
  now += 5 * 60_000;
  await assert.rejects(permits.spend(late, 'anna', asking(10)), refused('expired'));
});

test('of two calls that spend one permit at the same moment, one goes through', async () => {
  const permits = discountPermits(KEY, memoryLedger(() => 0), () => 0);
  const permit = permits.issue('anna', asking(10));
  const spent = await Promise.allSettled([1, 2, 3].map(() => permits.spend(permit, 'anna', asking(10))));
  assert.deepEqual(spent.map(({ status }) => status).sort(), ['fulfilled', 'rejected', 'rejected']);
});

test('a quote is no permit and a permit is no quote, though one key makes both', async () => {
  const permits = discountPermits(KEY, memoryLedger(() => 0), () => 0);
  await assert.rejects(permits.spend(await quoteSeal(KEY).sign(CLAIMS), 'anna', asking(10)), refused('malformed'));
  assert.equal(await quoteSeal(KEY).open(permits.issue('anna', asking(10))), null);
});
