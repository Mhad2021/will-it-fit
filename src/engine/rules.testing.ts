// What the packer's tests hold every plan to, worked out from the plan alone and with none of the packer's code, and
// the random homes they pack. A test module, left out of the build.

import { catalogItem, CUBIC_INCHES_PER_CU_FT } from './catalog.ts';
import type { CatalogKind } from './catalog.ts';
import { turnedSize } from './contract.ts';
import type { LoadItem, LoadPlan, Placement } from './contract.ts';
import { itemsFor } from './wanted.ts';
import { KINDS } from './words.ts';

const HAIR = 1e-6;

const overlap = (a: number, b: number, c: number, d: number) => Math.min(a + b, c + d) - Math.max(a, c);
const meet = (a: Placement, b: Placement, axis: 'x' | 'y' | 'z') => (
  overlap(a.at[axis], a.size[axis], b.at[axis], b.size[axis]) > HAIR
);
const areaOver = (a: Placement, b: Placement) => (meet(a, b, 'x') && meet(a, b, 'z')
  ? overlap(a.at.x, a.size.x, b.at.x, b.size.x) * overlap(a.at.z, a.size.z, b.at.z, b.size.z) : 0);
const topOf = ({ at, size }: Placement) => at.y + size.y;
const under = (plan: LoadPlan, placed: Placement) => plan.placements.filter((other) => (
  Math.abs(topOf(other) - placed.at.y) < HAIR && areaOver(placed, other) > 0
));

function placeProblems(plan: LoadPlan, placed: Placement): string[] {
  const { item, at, size, turn, uid } = placed;
  const { length, height, width } = plan.truck.inside;
  const turned = turnedSize(item.size, turn);
  const inside = at.x >= 0 && at.y >= 0 && at.z >= 0 && at.x + size.x <= length + HAIR && topOf(placed) <= height + HAIR
    && at.z + size.z <= width + HAIR;
  const held = under(plan, placed).reduce((sum, other) => sum + areaOver(placed, other), 0) / (size.x * size.z);
  return [
    uid !== item.uid && `${uid} holds ${item.uid}`,
    !item.turns.includes(turn) && `${uid} stands ${turn}, which it may not`,
    (size.x !== turned.x || size.y !== turned.y || size.z !== turned.z) && `${uid} has not the size its turn gives`,
    !inside && `${uid} leaves the box`,
    at.y > 0 && held < 0.7 - HAIR && `${uid} has ${Math.round(held * 100)}% of its base held`,
    at.y > 0 && item.weight > 400 && `${uid} weighs ${item.weight} lb and stands on another item`,
  ].filter((problem) => problem !== false);
}

// The pounds that come down on each item, worked out from the roof to the floor. What an item holds up and its own
// weight go to the tops under it by the area each one holds.
export function weightsOn(plan: LoadPlan): Map<string, number> {
  const carried = new Map(plan.placements.map(({ uid }) => [uid, 0]));
  for (const placed of [...plan.placements].sort((a, b) => b.at.y - a.at.y)) {
    const tops = under(plan, placed);
    const held = tops.reduce((sum, other) => sum + areaOver(placed, other), 0);
    const pushes = placed.item.weight + carried.get(placed.uid)!;
    tops.forEach((other) => carried.set(other.uid, carried.get(other.uid)! + pushes * areaOver(placed, other) / held));
  }
  return carried;
}

function pairProblems(a: Placement, b: Placement): string[] {
  const beneath = areaOver(a, b) > 0 && topOf(a) <= b.at.y + HAIR;
  const behind = meet(a, b, 'y') && meet(a, b, 'z') && a.at.x + a.size.x <= b.at.x + HAIR;
  return [
    a.order < b.order && meet(a, b, 'x') && meet(a, b, 'y') && meet(a, b, 'z') && `${a.uid} and ${b.uid} overlap`,
    beneath && a.order > b.order && `${b.uid} is loaded before ${a.uid} beneath it`,
    behind && a.order > b.order && `${b.uid} is loaded before ${a.uid} behind it`,
  ].filter((problem) => problem !== false);
}

// Everything wrong with a plan for these items, in words. An empty list is a load a crew can really build.
export function brokenRules(plan: LoadPlan, items: readonly LoadItem[]): string[] {
  const { placements, leftOut, truck } = plan;
  const volume = placements.reduce((sum, { size: { x, y, z } }) => sum + x * y * z, 0);
  const weight = placements.reduce((sum, { item }) => sum + item.weight, 0);
  const box = truck.inside.length * truck.inside.height * truck.inside.width;
  const uids = [...placements.map(({ uid }) => uid), ...leftOut.map(({ uid }) => uid)].sort().join();
  const orders = placements.map(({ order }) => order).sort((a, b) => a - b);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const bears = new Map(placements.map(({ uid, item }) => [uid, item.bears]));
  return [
    uids !== items.map(({ uid }) => uid).sort().join() && 'an item is missing or there twice',
    weight > truck.maxLoad && `${weight} lb is over the ${truck.maxLoad} lb the truck takes`,
    orders.some((order, i) => order !== i) && 'the order has a gap',
    !near(plan.weight, weight) && 'the weight is wrong',
    !near(plan.usedCuFt, volume / CUBIC_INCHES_PER_CU_FT) && 'the volume is wrong',
    !near(plan.truckCuFt, box / CUBIC_INCHES_PER_CU_FT) && 'the room of the truck is wrong',
    !near(plan.fill, volume / box) && 'the fill is wrong',
    !near(plan.reach, Math.max(0, ...placements.map(({ at, size }) => at.x + size.x))) && 'the reach is wrong',
    ...[...weightsOn(plan)].map(([uid, pounds]) => pounds > bears.get(uid)! + 1e-3 && `${uid} carries ${pounds} lb`),
    ...placements.flatMap((placed) => placeProblems(plan, placed)),
    ...placements.flatMap((a) => placements.flatMap((b) => (a === b ? [] : pairProblems(a, b)))),
  ].filter((problem) => problem !== false);
}

// The share of the truck's room up to the last item that the load fills.
export function density({ usedCuFt, reach, truck: { inside } }: LoadPlan): number {
  return usedCuFt * CUBIC_INCHES_PER_CU_FT / (reach * inside.height * inside.width);
}

// Random numbers from a seed, so a home that breaks a rule can be packed again (xorshift32).
export function numbersFrom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

type List = [string, number][];

const BEDROOM: List = [['queen_bed', 1], ['dresser', 1], ['nightstand', 2], ['mirror', 1], ['floor_lamp', 1]];
const LIVING_ROOM: List = [
  ['sofa', 1], ['armchair', 1], ['coffee_table', 1], ['side_table', 1], ['tv_stand', 1], ['tv', 1], ['bookshelf', 1],
  ['rug', 1],
];

// The homes the packer is measured on.
export const HOMES: Record<'studio' | 'two bedroom' | 'four bedroom', List> = {
  studio: [
    ['queen_bed', 1], ['loveseat', 1], ['coffee_table', 1], ['tv_stand', 1], ['small_tv', 1], ['desk', 1],
    ['office_chair', 1], ['dresser', 1], ['nightstand', 1], ['floor_lamp', 1], ['small_box', 4], ['medium_box', 8],
    ['large_box', 4], ['suitcase', 2],
  ],
  'two bedroom': [
    ...LIVING_ROOM, ...BEDROOM, ['full_bed', 1], ['dresser', 1], ['nightstand', 1], ['desk', 1], ['office_chair', 1],
    ['dining_set', 1], ['microwave', 1], ['bicycle', 1], ['small_box', 10], ['medium_box', 18], ['large_box', 10],
    ['dish_box', 4], ['wardrobe_box', 3],
  ],
  'four bedroom': [
    ...LIVING_ROOM, ...BEDROOM, ...BEDROOM, ['king_bed', 1], ['twin_bed', 1], ['dresser', 1], ['nightstand', 2],
    ['desk', 1], ['office_chair', 1], ['dining_set', 1], ['dining_chair', 2], ['washer_dryer', 1], ['microwave', 1],
    ['bicycle', 2], ['tool_chest', 1], ['small_box', 14], ['medium_box', 26], ['large_box', 14], ['dish_box', 6],
    ['wardrobe_box', 5], ['tote', 6],
  ],
};

export function homeOf(list: List): LoadItem[] {
  const made = new Map<string, number>();
  return itemsFor({ items: list.map(([item, count]) => ({ item, count })), custom: [] }, (kind) => {
    made.set(kind, (made.get(kind) ?? 0) + 1);
    return `${kind}-${made.get(kind)}`;
  });
}

// A home nobody planned: any kinds of the catalog, a few of each, many boxes, and now and then a thing of its own size.
export function randomHome(seed: number, most = 90): LoadItem[] {
  const next = numbersFrom(seed);
  const upTo = (limit: number) => Math.floor(next() * limit);
  const boxes = KINDS.filter((kind) => catalogItem(kind, '').group === 'box');
  const items: LoadItem[] = [];
  const size = 1 + upTo(most);
  while (items.length < size) {
    const boxed = next() < 0.4;
    const kind: CatalogKind = boxed ? boxes[upTo(boxes.length)] : KINDS[upTo(KINDS.length)];
    for (let count = 1 + upTo(boxed ? 12 : 2); count > 0; count -= 1) {
      items.push(catalogItem(kind, `thing-${items.length + 1}`));
    }
    if (next() < 0.1) {
      const [l, h, w] = [4 + upTo(70), 4 + upTo(70), 4 + upTo(50)];
      const box = catalogItem('medium_box', `thing-${items.length + 1}`);
      const [weight, bears] = [5 + upTo(500), upTo(3) * 60];
      items.push({ ...box, kind: 'custom', group: 'odd', size: { l, h, w }, weight, bears });
    }
  }
  return items.slice(0, size);
}
