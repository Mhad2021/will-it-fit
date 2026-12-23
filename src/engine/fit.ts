// The questions a visitor asks before adding something: will it fit, where would it go, which truck would it take, and
// how much room is left. Each one is answered by packing, never by comparing volumes, so what the page says here is
// what happens once the item is added.

import { catalogItem, CUBIC_INCHES_PER_CU_FT, TRUCKS } from './catalog.ts';
import type { Ghost, LoadItem, LoadPlan, Placement, TruckSpec, Vec3 } from './contract.ts';
import { Load, shapesOf } from './load.ts';
import { packLoad } from './pack.ts';

export const itemsOf = (plan: LoadPlan): LoadItem[] => [...plan.placements.map(({ item }) => item), ...plan.leftOut];

// Where an item would stand beside the load, with the other parts it comes with, as a bed has. It fits when the same
// truck takes it all and nothing else has to stay behind.
export function ghostFor(plan: LoadPlan, item: LoadItem, others: LoadItem[] = []): Ghost {
  const next = packLoad([...itemsOf(plan), item, ...others], { previous: plan });
  const placement = next.placements.find(({ uid }) => uid === item.uid) ?? null;
  if (!placement || next.leftOut.length > plan.leftOut.length) {
    return { item, placement: null, fits: false };
  }
  return next.truck.id === plan.truck.id
    ? { item, placement, fits: true }
    : { item, placement: null, fits: false, needs: next.truck.id };
}

// Whether a place is free as the load stands now. A thing may fit only once the crew packs the rest around it.
export function isFree({ placements }: LoadPlan, { at, size }: Placement): boolean {
  const apart = (axis: keyof Vec3, other: Placement) => (
    at[axis] + size[axis] <= other.at[axis] || other.at[axis] + other.size[axis] <= at[axis]
  );
  return placements.every((other) => apart('x', other) || apart('y', other) || apart('z', other));
}

export interface Miss {
  inches: number;
  // The side of the cargo box the item is too large for.
  side: 'length' | 'height' | 'width';
}

// By how much an item is too large for an empty truck, turned the best way it may be, or null when it goes in.
export function missOf(item: LoadItem, { inside }: TruckSpec = TRUCKS[TRUCKS.length - 1]): Miss | null {
  const missed = (size: Vec3): Miss => ([
    { side: 'length', inches: size.x - inside.length },
    { side: 'height', inches: size.y - inside.height },
    { side: 'width', inches: size.z - inside.width },
  ] satisfies Miss[]).reduce((a, b) => (b.inches > a.inches ? b : a));
  const least = shapesOf(item).map(({ size }) => missed(size)).reduce((a, b) => (b.inches < a.inches ? b : a));
  return least.inches > 0 ? least : null;
}

// How many more medium boxes go in around what stands now.
export function roomLeft(plan: LoadPlan): number {
  const { truck, placements, weight, truckCuFt, usedCuFt } = plan;
  const box = catalogItem('medium_box', 'box');
  const boxCuFt = box.size.l * box.size.h * box.size.w / CUBIC_INCHES_PER_CU_FT;
  const most = Math.floor(Math.min((truck.maxLoad - weight) / box.weight, (truckCuFt - usedCuFt) / boxCuFt));
  if (most <= 0) {
    return 0;
  }
  const load = new Load(truck, placements.length + most);
  placements.forEach(({ item, turn, at }) => load.putBack(item, turn, at));
  const boxes = Array.from({ length: most }, (_, i) => ({ ...box, uid: `box-${i}` }));
  return most - load.place(boxes).length;
}
