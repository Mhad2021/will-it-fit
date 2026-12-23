// The price of a load, against figures worked out by hand from the example rate card.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogItem } from './catalog.ts';
import type { CatalogKind } from './catalog.ts';
import type { LoadPlan, Trip } from './contract.ts';
import { packLoad } from './pack.ts';
import { dollars, NO_TRIP, priceLoad } from './quote.ts';
import { randomHome } from './rules.testing.ts';

const loaded = (kinds: Partial<Record<CatalogKind, number>>): LoadPlan => packLoad(
  Object.entries(kinds).flatMap(([kind, count]) => (
    Array.from({ length: count }, (_, i) => catalogItem(kind as CatalogKind, `${kind}-${i}`))
  )),
);
const trip = (more: Partial<Trip>): Trip => ({ ...NO_TRIP, from: 'Dallas, TX', to: 'Austin, TX', ...more });
const linesOf = (plan: LoadPlan, way: Trip, discountPercent = 0) => (
  priceLoad(plan, way, { discountPercent }).lines.map(({ label, cents }) => [label, cents])
);

test('a local move pays the crew and the truck by the hour', () => {
  // 100 medium boxes are 300 cu ft, for 2 movers at 40 cu ft an hour each: 3.75 hours, and 10 miles at 35 an hour. That
  // is 4.04 hours, billed as 4.5, at $62 for each mover and $30 for the truck.
  const quote = priceLoad(loaded({ medium_box: 100 }), trip({ to: 'Dallas, TX' }));
  assert.deepEqual([quote.cuFt, quote.miles, quote.crew, quote.hours, quote.totalCents], [300, 10, 2, 4.5, 69_300]);
});

test('a long distance move pays by the cubic foot and the mile', () => {
  // 208 miles add 2.08 times 18 cents to the $3.00, so 300 cu ft are billed at $3.37.
  const quote = priceLoad(loaded({ medium_box: 100 }), trip({}));
  assert.deepEqual([quote.miles, quote.totalCents], [208, 300 * 337]);
  // A small load is billed as 250 cu ft.
  assert.equal(priceLoad(loaded({ sofa: 1 }), trip({})).totalCents, 250 * 337);
});

test('without both cities the loading alone is priced, and the miles are missing', () => {
  const quote = priceLoad(loaded({ medium_box: 100 }), trip({ to: null }));
  assert.deepEqual([quote.miles, quote.hours, quote.lines.map(({ label }) => label)], [null, 2, ['Loading']]);
  assert.equal(quote.totalCents, 2 * (2 * 6200 + 3000));
});

test('stairs and heavy things have lines of their own, and a piano takes a third mover', () => {
  const plan = loaded({ medium_box: 100, upright_piano: 1 });
  const cuFt = Math.round(plan.usedCuFt);
  assert.deepEqual(linesOf(plan, trip({ stairsFrom: 2, stairsTo: 1 })), [
    ['Long distance move', cuFt * 337], ['Stairs', 3 * cuFt * 12], ['Heavy item', 480 * 50],
  ]);
  assert.equal(priceLoad(plan, trip({})).crew, 3);
  assert.deepEqual(linesOf(loaded({ fridge: 1 }), trip({})).map(([label]) => label), ['Long distance move']);
});

test('a discount is a line of its own, and every total is the sum of its lines in whole cents', () => {
  const lines = linesOf(loaded({ medium_box: 100 }), trip({}), 10);
  assert.deepEqual(lines, [['Long distance move', 101_100], ['Discount', -10_110]]);
  for (let seed = 1; seed <= 30; seed += 1) {
    const plan = packLoad(randomHome(seed, 30));
    const quote = priceLoad(plan, trip({ stairsTo: seed % 4 }), { discountPercent: seed % 26 });
    assert.ok(quote.lines.every(({ cents }) => Number.isInteger(cents)));
    assert.equal(quote.totalCents, quote.lines.reduce((sum, { cents }) => sum + cents, 0));
    assert.ok(quote.totalCents > 0);
  }
});

test('a discount outside 0 to 25 whole percent is a mistake of the code, and never a price', () => {
  const plan = loaded({ sofa: 1 });
  for (const discountPercent of [-1, 26, 100, 2.5, NaN, Infinity]) {
    assert.throws(() => priceLoad(plan, trip({}), { discountPercent }), RangeError, String(discountPercent));
  }
});

test('an empty truck costs nothing, and what stays on the curb is not billed', () => {
  assert.deepEqual([priceLoad(packLoad([]), trip({})).totalCents, priceLoad(packLoad([]), trip({})).lines], [0, []]);
  const plan = loaded({ large_box: 400 });
  assert.equal(priceLoad(plan, trip({})).cuFt, Math.round(255 * 18 * 24 * 18 / 1728));
  assert.equal(dollars(-24_688), '-$246.88');
});
