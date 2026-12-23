// The packer: every hard rule on a few hundred random homes, packed at once and changed thing by thing, the choice of
// the truck, what stays where in a changed load, and the marks of a load a crew would build.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogItem, crateItem, TRUCKS } from './catalog.ts';
import type { CatalogKind } from './catalog.ts';
import type { LoadItem, LoadPlan, Placement } from './contract.ts';
import { packLoad } from './pack.ts';
import { brokenRules, density, HOMES, homeOf, numbersFrom, randomHome } from './rules.testing.ts';

const some = (kind: CatalogKind, count: number): LoadItem[] => (
  Array.from({ length: count }, (_, i) => catalogItem(kind, `${kind}-${i + 1}`))
);
const sizeOf = (plan: LoadPlan) => TRUCKS.findIndex(({ id }) => id === plan.truck.id);
const placeOf = (plan: LoadPlan, uid: string) => plan.placements.find((placed) => placed.uid === uid)!;
const spots = (plan: LoadPlan) => (
  plan.placements.map(({ uid, at, turn }) => `${uid} ${at.x} ${at.y} ${at.z} ${turn}`).sort()
);
const HOMES_TRIED = 250;

test('no random home breaks a rule of loading', () => {
  for (let seed = 1; seed <= HOMES_TRIED; seed += 1) {
    const items = randomHome(seed);
    assert.deepEqual(brokenRules(packLoad(items), items), [], `home ${seed}`);
  }
});

test('a load changed thing by thing breaks no rule either, and holds and costs what a fresh one does', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const next = numbersFrom(seed);
    const all = randomHome(seed + 5000, 60);
    let items = all.slice(0, Math.ceil(all.length / 2));
    let plan = packLoad(items);
    for (let step = 0; step < 6; step += 1) {
      const added = all.filter((item) => !items.includes(item) && next() < 0.3);
      items = [...items.filter(() => next() > 0.15), ...added];
      plan = packLoad(items, { previous: plan });
      assert.deepEqual(brokenRules(plan, items), [], `home ${seed}, step ${step}`);
      const fresh = packLoad(items);
      assert.ok(sizeOf(plan) <= sizeOf(fresh), `home ${seed}, step ${step} took a larger truck than it needs`);
      assert.deepEqual([plan.usedCuFt.toFixed(6), plan.weight], [fresh.usedCuFt.toFixed(6), fresh.weight]);
    }
  }
});

test('the same home is packed alike each time, whatever order its things are named in', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const items = randomHome(seed);
    const shuffled = items.map((item) => ({ item, key: item.uid.split('').reverse().join('') }))
      .sort((a, b) => (a.key < b.key ? -1 : 1)).map(({ item }) => item);
    const [plan, again, other] = [packLoad(items), packLoad(items), packLoad(shuffled)];
    assert.deepEqual(spots(again), spots(plan));
    const measures = ({ truck, reach, usedCuFt }: LoadPlan) => [truck.id, reach, usedCuFt.toFixed(6)];
    assert.deepEqual(measures(other), measures(plan));
  }
});

test('the smallest truck that takes everything is chosen, by room, by weight and by the largest thing', () => {
  assert.equal(packLoad([]).truck.id, '10');
  assert.equal(packLoad(some('sofa', 1)).truck.id, '10');
  // A king mattress on its side is 76 inches high, and the 10 ft truck 74.
  assert.equal(packLoad(some('king_mattress', 1)).truck.id, '15');
  assert.equal(packLoad(some('kayak', 1)).truck.id, '15');
  // Five safes would find room in the 10 ft truck, which takes 2,850 lb.
  assert.equal(packLoad(some('gun_safe', 5)).truck.id, '15');
  // The 20 ft truck is larger than the 15 ft one and takes less weight.
  assert.equal(packLoad(some('gun_safe', 10)).truck.id, '15');
  assert.equal(packLoad(some('gun_safe', 11)).truck.id, '26');
});

test('what no truck takes beside the rest stays on the curb, and the largest truck is as full as it gets', () => {
  const boxes = some('large_box', 400);
  const plan = packLoad(boxes);
  // A large box carries two more, so 17 rows of 5 stand three high, and no crew loads another one.
  assert.deepEqual([plan.truck.id, plan.placements.length, plan.leftOut.length], ['26', 255, 145]);
  assert.deepEqual(brokenRules(plan, boxes), []);
  const statue = crateItem('statue-1', 'Statue', { l: 60, h: 120, w: 60 }, 300);
  const beside = packLoad([...some('sofa', 2), statue]);
  assert.deepEqual(beside.leftOut, [statue]);
  assert.equal(beside.placements.length, 2);
});

test('things already loaded stay where they are when the new ones fit around them', () => {
  const home = homeOf(HOMES.studio);
  const before = packLoad(home);
  const after = packLoad([...home, ...some('guitar', 1), ...some('bar_stool', 2)], { previous: before });
  assert.equal(after.truck.id, before.truck.id);
  const stayed = new Set(spots(after));
  assert.deepEqual(spots(before).filter((spot) => !stayed.has(spot)), []);
});

test('what stood on a thing that is taken off comes down, and the rest stays', () => {
  const items = [...some('dresser', 1), ...some('medium_box', 2)];
  const before = packLoad(items);
  const on = before.placements.filter(({ at }) => at.y > 0).map(({ uid }) => uid);
  assert.ok(on.length > 0, 'a box stands on the dresser');
  const boxes = items.slice(1);
  const after = packLoad(boxes, { previous: before });
  assert.deepEqual(brokenRules(after, boxes), []);
});

test('a load that got clearly longer than it has to be is packed again', () => {
  // Twelve boxes stand between the cab and the sofas. Without them, the crew loads the sofas at the cab.
  const [boxes, sofas] = [some('wardrobe_box', 24), some('sofa', 2)];
  const first = packLoad(boxes);
  const both = packLoad([...boxes, ...sofas], { previous: first });
  const alone = packLoad(sofas, { previous: both });
  assert.deepEqual([alone.truck.id, alone.reach], [packLoad(sofas).truck.id, packLoad(sofas).reach]);
});

test('a load reads as a crew built it: heavy things low, light ones high, sofas on end where it saves floor', () => {
  const items = [...homeOf(HOMES['two bedroom']), ...some('upright_piano', 1)];
  const plan = packLoad(items);
  assert.equal(placeOf(plan, 'upright_piano-1').at.y, 0);
  assert.equal(placeOf(plan, 'sofa-1').size.y, 84);
  const heightOf = (picks: (item: LoadItem) => boolean) => {
    const picked = plan.placements.filter(({ item }) => picks(item));
    return picked.reduce((sum, { at }) => sum + at.y, 0) / picked.length;
  };
  assert.ok(heightOf(({ weight }) => weight > 100) + 10 < heightOf(({ weight }) => weight <= 40));
});

test('mattresses stand on the floor, flat along a side wall', () => {
  for (let extra = 0; extra < 12; extra += 1) {
    const home = [...homeOf(HOMES['two bedroom']), ...some('large_box', extra), ...some('wardrobe', extra % 3)];
    const plan = packLoad(home);
    const mattresses = plan.placements.filter(({ item }) => item.group === 'mattress');
    assert.ok(mattresses.length === 3 && mattresses.every(({ turn, at }) => turn === 'onSide' && at.y === 0));
    assert.ok(mattresses.some(({ at, size }) => at.z === 0 || at.z + size.z === plan.truck.inside.width));
  }
});

test('a viewer at the open side sees the things people know, and the panels stand behind them', () => {
  // The part of the way across the truck, from the driver's side to the open one, at which the faces of things stand.
  const across = (plan: LoadPlan, picks: (placed: Placement) => boolean) => {
    const picked = plan.placements.filter(picks);
    const face = ({ size }: Placement) => size.x * size.y;
    const area = picked.reduce((sum, placed) => sum + face(placed), 0);
    const moment = picked.reduce((sum, placed) => sum + face(placed) * (placed.at.z + placed.size.z / 2), 0);
    return moment / area / plan.truck.inside.width;
  };
  const isPanel = ({ size }: Placement) => size.z <= 12 && size.y >= 30 && size.x >= 30;
  for (const name of ['studio', 'two bedroom'] as const) {
    const plan = packLoad(homeOf(HOMES[name]));
    const panels = across(plan, isPanel);
    const known = across(plan, (placed) => !isPanel(placed) && placed.item.group !== 'box');
    assert.ok(panels < 0.4 && known > 0.5, `${name}: panels at ${panels}, known things at ${known}`);
  }
});

test('homes fill about three fifths of the truck up to the door, which is what their tops may carry', () => {
  assert.ok(density(packLoad(homeOf(HOMES['two bedroom']))) > 0.65);
  assert.ok(density(packLoad(homeOf(HOMES.studio))) > 0.6);
  // The same things with tops that carry anything leave far less air, so it is the weights and not the search.
  const strong = homeOf(HOMES['two bedroom']).map((item) => ({ ...item, bears: 1000 }));
  assert.ok(density(packLoad(strong)) > 0.75);
});
