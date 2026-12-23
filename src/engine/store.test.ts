// The store: states that never change under a reader, uids that are never given twice, a discount and a hold that belong
// to the load they were given for, and a saved load that is read as if a stranger wrote it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ghostFor } from './fit.ts';
import { catalogItem } from './catalog.ts';
import { createLoadStore } from './store.ts';
import type { SavedLoad } from './store.ts';
import { orderKey } from './trip.ts';
import type { Wanted } from './wanted.ts';

const wanted = (items: Record<string, number>, custom: Wanted['custom'] = []): Wanted => (
  { items: Object.entries(items).map(([item, count]) => ({ item, count })), custom }
);
const CLOCK = { name: 'Grandfather clock', length_in: 22, width_in: 14, height_in: 80, weight_lb: 120, count: 1 };

test('each change makes one new state, tells every listener once and leaves the old state alone', () => {
  const store = createLoadStore();
  let told = 0;
  const leave = store.subscribe(() => {
    told += 1;
  });
  const empty = store.get();
  const added = store.add(wanted({ queen_bed: 1, sofa: 1 }, [CLOCK]));
  assert.deepEqual(added.map(({ uid }) => uid), [
    'queen_mattress-1', 'box_spring-1', 'bed_frame-1', 'headboard-1', 'sofa-1', 'custom-1',
  ]);
  assert.deepEqual([told, store.get().version, empty.items.length, empty.version], [1, 1, 0, 0]);
  assert.equal(store.get(), store.get());
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  assert.deepEqual([told, store.get().quote.miles, store.get().plan.placements.length], [2, 208, 6]);
  store.add(wanted({}));
  store.remove(['nothing-1']);
  assert.equal(told, 2);
  leave();
  store.clear();
  assert.deepEqual([told, store.get().items, store.get().trip.from], [2, [], 'Dallas, TX']);
});

test('a uid is never given twice, so a new thing is not taken for the one that just left', () => {
  const store = createLoadStore();
  store.add(wanted({ sofa: 2 }));
  store.remove(['sofa-2']);
  assert.equal(store.add(wanted({ sofa: 1 }))[0].uid, 'sofa-3');
  store.clear();
  assert.equal(store.add(wanted({ sofa: 1 }))[0].uid, 'sofa-4');
});

test('a question about a thing is forgotten once the load changes, and stays when the trip does', () => {
  const store = createLoadStore();
  store.setGhost(ghostFor(store.get().plan, catalogItem('sofa', 'asked-1')));
  store.setTrip({ stairsFrom: 1 });
  assert.ok(store.get().ghost?.fits);
  store.add(wanted({ sofa: 1 }));
  assert.equal(store.get().ghost, null);
});

test('a discount is for the load and the trip the dispatcher saw, and comes back with them', () => {
  const store = createLoadStore();
  store.add(wanted({ medium_box: 100 }));
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  const full = store.get().quote.totalCents;
  store.setDiscount(10);
  const seen = store.get().quote.totalCents;
  assert.equal(seen, full - Math.round(full / 10));
  store.add(wanted({ upright_piano: 1 }));
  assert.equal(store.get().discountPercent, 0);
  store.remove(['upright_piano-1']);
  assert.deepEqual([store.get().discountPercent, store.get().quote.totalCents], [10, seen]);
  store.setTrip({ to: 'Seattle, WA' });
  assert.equal(store.get().discountPercent, 0);
  // The day of the move changes no price.
  store.setTrip({ to: 'Austin, TX', date: '2027-01-09' });
  assert.equal(store.get().discountPercent, 10);
});

test('a held truck is for the load, the trip and the day it was booked with, and comes back with them', () => {
  const store = createLoadStore();
  store.add(wanted({ sofa: 1, medium_box: 12 }));
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  const hold = { number: 'WIF-TEST22', date: '2027-01-09', window: 'morning' };
  store.setHold(hold);
  assert.deepEqual([store.get().hold, store.get().trip.date], [hold, '2027-01-09']);
  store.add(wanted({ bicycle: 1 }));
  assert.equal(store.get().hold, null);
  store.remove(['bicycle-1']);
  assert.equal(store.get().hold, hold);
  store.setTrip({ date: '2027-01-10' });
  assert.equal(store.get().hold, null);
  store.setTrip({ date: '2027-01-09', stairsTo: 2 });
  assert.equal(store.get().hold, null);
  store.setTrip({ stairsTo: 0 });
  assert.equal(store.get().hold, hold);
});

test('a truck held for another order than the one on the page leaves the page as it is', () => {
  const store = createLoadStore();
  store.add(wanted({ sofa: 1 }));
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  const order = orderKey(store.order());
  store.add(wanted({ bicycle: 1 }));
  store.setHold({ number: 'WIF-TEST22', date: '2027-01-09', window: 'morning' }, order);
  assert.deepEqual([store.get().hold, store.get().trip.date], [null, null]);
});

test('more things than one move takes are refused, and nothing is loaded', () => {
  const store = createLoadStore();
  store.add(wanted({ small_box: 150 }));
  assert.throws(() => store.add(wanted({ small_box: 151 })), /301 things, and one move takes 300/);
  assert.equal(store.get().items.length, 150);
});

test('a saved load comes back through JSON as it was', () => {
  const store = createLoadStore();
  store.add(wanted({ sectional: 1, medium_box: 12 }, [{ ...CLOCK, count: 2 }]));
  const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX', date, stairsFrom: 3 });
  store.setDiscount(15);
  store.setHold({ number: 'WIF-TEST22', date, window: 'afternoon' });
  const back = createLoadStore(JSON.parse(JSON.stringify(store.save())) as SavedLoad);
  assert.equal(back.session, store.session);
  assert.deepEqual(back.get().items, store.get().items);
  assert.deepEqual(back.get().trip, store.get().trip);
  assert.deepEqual(back.get().hold, { number: 'WIF-TEST22', date, window: 'afternoon' });
  assert.deepEqual([back.get().quote.totalCents, back.get().discountPercent], [store.get().quote.totalCents, 15]);
  assert.equal(back.add(wanted({ medium_box: 1 }))[0].uid, 'medium_box-13');
});

test('a store goes back to a saved load, its hold and its uids, whatever was loaded since', () => {
  const store = createLoadStore();
  store.add(wanted({ sofa: 2 }));
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  store.setHold({ number: 'WIF-TEST22', date: '2027-01-09', window: 'morning' });
  const mine = store.save();
  store.clear();
  store.setTrip({ from: 'Seattle, WA', to: 'Denver, CO', date: null });
  store.add(wanted({ sofa: 1, king_bed: 1 }));
  store.setDiscount(10);
  store.restore({ ...mine, trip: { ...mine.trip, date: undefined } });
  assert.deepEqual(store.get().items.map(({ uid }) => uid), ['sofa-1', 'sofa-2']);
  assert.deepEqual([store.get().trip.from, store.get().discountPercent, store.get().hold], ['Dallas, TX', 0, null]);
  assert.equal(store.add(wanted({ sofa: 1 }))[0].uid, 'sofa-4');
  store.restore(mine);
  assert.equal(store.get().items.length, 2);
});

test('what storage holds is read as a stranger\'s: garbage is dropped, and never thrown', () => {
  for (const garbage of [null, 7, 'load', [], { items: 'sofa' }, { items: {}, trip: [], session: {} }]) {
    const store = createLoadStore(garbage as unknown as SavedLoad);
    assert.deepEqual([store.get().items, store.get().trip.from, store.get().discountPercent], [[], null, 0]);
    assert.match(store.session, /^[\w-]{36}$/);
  }
  const store = createLoadStore({
    session: '<script>',
    items: [
      { uid: 'sofa-1', kind: 'sofa' }, { uid: 'sofa-1', kind: 'desk' }, { uid: 'desk-1', kind: 'spaceship' },
      { uid: 'desk-9', kind: 'queen_bed' },
      { uid: 'desk-2', kind: '__proto__' }, { uid: 'DROP TABLE', kind: 'desk' }, null, 3,
      { ...CLOCK, uid: 'custom-1', height_in: 1e9 }, { ...CLOCK, uid: 'custom-2', weight_lb: 'NaN' },
      { ...CLOCK, uid: 'custom-3' },
    ],
    trip: { from: 'Dallas', to: 'Atlantis', date: '1999-01-01', stairs_from: 2, stairs_to: 1e6, price: 1 },
    discountPercent: 90,
    hold: { number: 'W'.repeat(400), date: '1999-01-01', window: 7 },
  } as unknown as SavedLoad);
  assert.deepEqual(store.get().items.map(({ uid, kind }) => [uid, kind]), [['sofa-1', 'desk'], ['custom-3', 'custom']]);
  assert.deepEqual(store.get().trip, { from: 'Dallas, TX', to: null, date: null, stairsFrom: 2, stairsTo: 0 });
  assert.deepEqual([store.get().discountPercent, store.get().hold], [0, null]);
  assert.notEqual(store.session, '<script>');
});
