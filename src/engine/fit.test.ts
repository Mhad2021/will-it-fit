// What the page says before a thing is added is what happens once it is.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogItem, crateItem, TRUCKS } from './catalog.ts';
import { ghostFor, isFree, missOf, roomLeft } from './fit.ts';
import { packLoad } from './pack.ts';
import { HOMES, homeOf, randomHome } from './rules.testing.ts';

test('a thing that fits is drawn where it will stand', () => {
  const home = homeOf(HOMES.studio);
  const plan = packLoad(home);
  const guitar = catalogItem('guitar', 'guitar-9');
  const ghost = ghostFor(plan, guitar);
  assert.ok(ghost.fits && ghost.placement);
  const after = packLoad([...home, guitar], { previous: plan });
  assert.deepEqual(after.placements.find(({ uid }) => uid === 'guitar-9'), ghost.placement);
});

test('a thing that needs a larger truck names it, and one that fits none says so', () => {
  const plan = packLoad([]);
  assert.equal(ghostFor(plan, catalogItem('hot_tub', 'a')).needs, '15');
  assert.equal(ghostFor(plan, catalogItem('motorcycle', 'a')).fits, true);
  const statue = ghostFor(plan, crateItem('a', 'Statue', { l: 50, h: 110, w: 50 }, 200));
  assert.deepEqual([statue.fits, statue.placement, statue.needs], [false, null, undefined]);
});

test('the promise of a ghost holds for random homes, whether the rest stays or is packed around it', () => {
  const free = new Set<boolean>();
  for (let seed = 1; seed <= 40; seed += 1) {
    const home = randomHome(seed + 300, 50);
    const plan = packLoad(home);
    const bike = catalogItem('bicycle', 'asked-1');
    const ghost = ghostFor(plan, bike);
    const after = packLoad([...home, bike], { previous: plan });
    const taken = after.truck.id === plan.truck.id && after.leftOut.length === plan.leftOut.length;
    assert.equal(ghost.fits, taken, `home ${seed}`);
    if (ghost.placement) {
      free.add(isFree(plan, ghost.placement));
      const stayed = plan.placements.every(({ uid, at }) => {
        const now = after.placements.find((placed) => placed.uid === uid)!.at;
        return now.x === at.x && now.y === at.y && now.z === at.z;
      });
      assert.ok(isFree(plan, ghost.placement) || !stayed, `home ${seed}`);
    }
  }
  assert.ok(free.has(true));
});

test('a miss is the least one over the turns a thing may take, on the side it is too large for', () => {
  assert.equal(missOf(catalogItem('hot_tub', 'a')), null);
  assert.deepEqual(missOf(catalogItem('hot_tub', 'a'), TRUCKS[0]), { side: 'height', inches: 10 });
  assert.deepEqual(missOf(crateItem('a', 'Boat', { l: 330, h: 50, w: 90 }, 900)), { side: 'length', inches: 16 });
  // Across the truck the pole misses its width by far. Along it, the length by 6 inches.
  assert.deepEqual(missOf(crateItem('a', 'Pole', { l: 10, h: 5, w: 320 }, 40)), { side: 'length', inches: 6 });
});

test('the boxes said to fit do fit, and the truck stays the same', () => {
  let kept = 0;
  let asked = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const home = randomHome(seed, 60);
    const plan = packLoad(home);
    const room = Math.min(roomLeft(plan), 200);
    if (plan.leftOut.length === 0 && plan.truck.id !== '26' && room > 0) {
      const boxes = Array.from({ length: room }, (_, i) => catalogItem('medium_box', `more-${i}`));
      const after = packLoad([...home, ...boxes], { previous: plan });
      asked += 1;
      kept += Number(after.truck.id === plan.truck.id && after.leftOut.length === 0);
    }
  }
  assert.ok(asked > 20);
  assert.equal(kept, asked);
});

test('a full truck has room for nothing more', () => {
  const boxes = Array.from({ length: 400 }, (_, i) => catalogItem('medium_box', `box-${i}`));
  assert.equal(roomLeft(packLoad(boxes)), 0);
});
