// The physical side of a load, on arrangements small enough to work out by hand: the weight through several layers,
// the share of a base that must be held, and the order the crew carries things in.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogItem, TRUCKS } from './catalog.ts';
import type { LoadItem, Vec3 } from './contract.ts';
import { Load } from './load.ts';
import type { Standing } from './load.ts';
import { loadingOrder } from './order.ts';

const crate = (uid: string, [l, h, w]: number[], more: Partial<LoadItem> = {}): LoadItem => (
  { ...catalogItem('medium_box', uid), size: { l, h, w }, weight: 50, bears: 100, turns: ['flat'], ...more }
);
const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const truck = TRUCKS[0];

test('a weight counts on every layer below it, not only on the one it rests on', () => {
  const load = new Load(truck, 4);
  assert.ok(load.putBack(crate('a', [20, 10, 20]), 'flat', at(0, 0, 0)));
  assert.ok(load.putBack(crate('b', [20, 10, 20]), 'flat', at(0, 10, 0)));
  assert.ok(load.putBack(crate('c', [20, 10, 20]), 'flat', at(0, 20, 0)));
  // `c` could carry it, and `a` below already holds 100 lb.
  assert.ok(!load.putBack(crate('d', [20, 10, 20], { weight: 1 }), 'flat', at(0, 30, 0)));
  assert.deepEqual(load.standing.map(({ carried }) => carried), [100, 50, 0]);
});

test('two supports share a weight by the area each one holds', () => {
  const load = new Load(truck, 3);
  load.putBack(crate('left', [20, 10, 10]), 'flat', at(0, 0, 0));
  load.putBack(crate('right', [20, 10, 30]), 'flat', at(0, 0, 10));
  assert.ok(load.putBack(crate('on both', [20, 10, 40], { weight: 80 }), 'flat', at(0, 10, 0)));
  assert.deepEqual(load.standing.map(({ carried }) => carried), [20, 60, 0]);
});

test('a base needs 70% of its area held, at one height, by things that may carry', () => {
  const on = (held: number, bears: number) => {
    const load = new Load(truck, 2);
    load.putBack(crate('below', [held, 10, 10], { bears }), 'flat', at(0, 0, 0));
    return load.putBack(crate('above', [100, 10, 10]), 'flat', at(0, 10, 0));
  };
  assert.deepEqual([on(70, 100), on(69, 100), on(70, 0), on(70, 49)], [true, false, false, false]);
});

test('an item is not put where it does not rest, over the weight limit, or off the floor when too heavy', () => {
  const load = new Load(truck, 4);
  assert.ok(!load.putBack(crate('floats', [10, 10, 10]), 'flat', at(0, 10, 0)));
  assert.ok(!load.putBack(crate('outside', [10, 10, 10]), 'flat', at(115, 0, 0)));
  load.putBack(crate('table', [40, 10, 40], { bears: 5000 }), 'flat', at(0, 0, 0));
  assert.ok(!load.putBack(crate('safe', [20, 10, 20], { weight: 401 }), 'flat', at(0, 10, 0)));
  const lead = crate('lead', [10, 10, 10], { weight: truck.maxLoad });
  assert.deepEqual(load.place([lead]), [lead]);
});

test('the first way in is a walk: nothing goes behind what already stands', () => {
  const [wall, box] = [crate('wall', [10, 70, 76]), crate('box', [10, 10, 10])];
  for (const walkIn of [false, true]) {
    const load = new Load(truck, 2, { walkIn });
    load.putBack(wall, 'flat', at(50, 0, 0));
    load.place([box]);
    assert.equal(load.standing[1].at.x, walkIn ? 60 : 0);
  }
});

const standing = (uid: string, [x, y, z]: number[], [dx, dy, dz]: number[]): Standing => ({
  item: crate(uid, [dx, dy, dz]), shape: { turn: 'flat', size: at(dx, dy, dz) }, at: at(x, y, z), carried: 0, under: [],
});

test('the crew loads from the cab to the door and from the floor up', () => {
  const load = [
    standing('door', [20, 0, 0], [10, 10, 20]), standing('on cab', [0, 10, 0], [10, 10, 10]),
    standing('cab', [0, 0, 0], [10, 10, 20]), standing('on door', [20, 10, 0], [10, 10, 10]),
  ];
  assert.deepEqual(loadingOrder(load)!.map(({ item }) => item.uid), ['cab', 'on cab', 'door', 'on door']);
});

test('items that wait for each other in a circle have no order', () => {
  // A board on a low block reaches back over the cab side. What stands on its end waits for it, a tall post in front
  // waits for that, and the block waits for the post behind it.
  const load = [
    standing('block', [50, 0, 0], [20, 10, 20]), standing('board', [20, 10, 0], [50, 10, 10]),
    standing('on board', [0, 20, 0], [30, 10, 20]), standing('post', [30, 0, 10], [20, 50, 10]),
  ];
  assert.equal(loadingOrder(load), null);
  assert.equal(loadingOrder(load.slice(0, 3))!.length, 3);
});
