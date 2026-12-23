// Packs a home into the smallest truck that takes it, the way a good crew loads: from the cab wall to the door, heavy
// and wide things down, boxes on top of them, chairs and other things nothing may stand on up under the roof. `Load`
// (load.ts) knows what a load must respect and what a spot costs. This file decides which kind goes next. It loads the
// truck in one sequence of kinds after another, lets a few kinds go earlier each time, and keeps the shortest load.
//
// Without an earlier plan, a load depends on the items alone and not on the order they were named in, so the server,
// which packs the same items on its own, comes to the same load. With one, things may stand elsewhere and the truck may
// be the smaller one that already holds them. What is loaded and what is left out stay the same, and with them the
// price.

import { CUBIC_INCHES_PER_CU_FT, TRUCKS } from './catalog.ts';
import type { LoadItem, LoadPlan, Placement, TruckSpec } from './contract.ts';
import { FLOOR_ONLY_OVER, isPanel, Load, shapesOf, USUAL_WEIGHTS } from './load.ts';
import type { Standing, Weights } from './load.ts';
import { loadingOrder } from './order.ts';

export interface PackOptions {
  // The plan the page shows now. What stands in it stays where it is when the rest fits around it.
  previous?: LoadPlan;
}

// The items that are packed alike.
type Kind = LoadItem[];

interface Loaded {
  load: Load;
  order: Standing[];
  left: LoadItem[];
}

// The sequences tried for a truck, fewer once a home holds more than 190 things. A quarter more of them took a fifth
// more time and made the loads 0.3 points denser at most.
const TRIES = 32;
const TRIED_THINGS = 6000;
// A truck is given up for the next larger one when the share of the home it leaves on the curb, times the tries so far,
// is over this. Of 1800 random homes, 6 would have gone in after all.
const HOPELESS = 1.5;
// How much longer the load may get before the crew takes it all out and loads again.
const SLACK = 1.15;
const SLACK_INCHES = 12;

const volumeOf = ({ size: { l, h, w } }: LoadItem) => l * h * w;
const total = <T>(all: readonly T[], of: (one: T) => number) => all.reduce((sum, one) => sum + of(one), 0);
const roomOf = ({ inside: { length, height, width } }: TruckSpec) => length * height * width;

// What the packer reads of an item. Two items with the same key can trade places.
function keyOf({ size: { l, h, w }, weight, bears, turns, group }: LoadItem): string {
  return [l, h, w, weight, bears, turns.join(), group].join('|');
}

// The kinds of a home with the ones that must stand on the floor first, then by footprint: a crew puts wide things
// down before small ones. The key settles a tie, so the sequence does not depend on the order the items came in.
function kindsOf(items: readonly LoadItem[]): Kind[] {
  const kinds = new Map<string, Kind>();
  for (const item of items) {
    const key = keyOf(item);
    kinds.set(key, [...(kinds.get(key) ?? []), item]);
  }
  const rank = ({ weight, size: { l, h, w } }: LoadItem) => (weight > FLOOR_ONLY_OVER ? 1e6 : 0) + l * w * 100 + h;
  return [...kinds].sort(([a, [x]], [b, [y]]) => rank(y) - rank(x) || (a < b ? -1 : 1)).map(([, kind]) => kind);
}

// The same numbers every time, from 0 to 1 (mulberry32), so a home is always packed alike.
function seeded(): () => number {
  let state = 1;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// The sequence with one to three kinds moved earlier.
function promoted(sequence: Kind[], next: () => number): Kind[] {
  const changed = [...sequence];
  for (let moves = 1 + Math.floor(next() * 3); moves > 0; moves -= 1) {
    const from = Math.floor(next() * changed.length);
    const [kind] = changed.splice(from, 1);
    changed.splice(Math.floor(next() * (from + 1)), 0, kind);
  }
  return changed;
}

type Unordered = Omit<Loaded, 'order'>;

// More of the home first, then a shorter load.
function asGood(a: Unordered, b: Unordered): boolean {
  const more = total(b.left, volumeOf) - total(a.left, volumeOf);
  return more !== 0 ? more > 0 : a.load.reach <= b.load.reach;
}

// Each weight a little higher or lower now and then, since homes differ in what they reward.
function varied(weights: Weights, next: () => number): Weights {
  const vary = (weight: number) => (next() < 0.3 ? weight * Math.exp(1.4 * (next() - 0.5)) : weight);
  return { door: vary(weights.door), touch: vary(weights.touch), overhang: vary(weights.overhang) };
}

interface Way {
  sequence: Kind[];
  weights: Weights;
}

// Loads the kinds one after the other. A load only gets longer and leaves more behind as it goes, so one that is
// already worse than `best` is given up, and null.
function loadIn(truck: TruckSpec, { sequence, weights }: Way, best: Loaded | null): Unordered | null {
  const load = new Load(truck, total(sequence.flat(), () => 1), { weights, walkIn: best === null });
  const left: LoadItem[] = [];
  for (const kind of sequence) {
    left.push(...load.place(kind));
    if (best && !asGood({ load, left }, best)) {
      return null;
    }
  }
  return { load, left };
}

// The best load of a truck. The first try walks every item in past what already stands, so its order always holds:
// there is one plan the crew can load even if no other had an order. With `all`, a truck that will not take everything
// is given up early.
function bestLoad(truck: TruckSpec, kinds: Kind[], all: boolean): Loaded {
  const things = kinds.flat();
  // One kind alone has one sequence, tried with and without the walk in.
  const tries = kinds.length < 2 ? 2 : Math.min(TRIES, Math.round(TRIED_THINGS / things.length));
  const next = seeded();
  let way: Way = { sequence: kinds, weights: USUAL_WEIGHTS };
  const first = loadIn(truck, way, null)!;
  let best: Loaded = { ...first, order: first.load.standing };
  for (let i = 1; i < tries; i += 1) {
    if (all && i * total(best.left, volumeOf) > HOPELESS * total(things, volumeOf)) {
      break;
    }
    const trial = i === 1 ? way : { sequence: promoted(way.sequence, next), weights: varied(way.weights, next) };
    const loaded = loadIn(truck, trial, best);
    const order = loaded && loadingOrder(loaded.load.standing);
    if (loaded && order) {
      best = { ...loaded, order };
      way = trial;
    }
  }
  return { ...best, order: facingTheViewer(best.order, truck) };
}

// A load and its mirror image are as good as each other, and a viewer sees one of them better: panels at the driver's
// side, and at the open side the things people know, which boxes are not.
function facingTheViewer(order: Standing[], { inside: { width } }: TruckSpec): Standing[] {
  const lean = total(order, ({ item, shape, at }) => {
    const { x, y, z } = shape.size;
    const wanted = isPanel(shape) ? -1 : Number(item.group !== 'box');
    return wanted * x * y * (at.z + z / 2 - width / 2);
  });
  return lean >= 0 ? order : order.map((standing) => (
    { ...standing, at: { ...standing.at, z: width - standing.at.z - standing.shape.size.z } }
  ));
}

function couldTake(truck: TruckSpec, items: readonly LoadItem[]): boolean {
  const { inside: { length, height, width }, maxLoad } = truck;
  const enters = (item: LoadItem) => shapesOf(item).some(({ size }) => (
    size.x <= length && size.y <= height && size.z <= width
  ));
  return total(items, ({ weight }) => weight) <= maxLoad && total(items, volumeOf) <= roomOf(truck)
    && items.every(enters);
}

// The smallest truck that takes everything, or the largest one with what does not fit left out.
function loadSmallest(items: readonly LoadItem[]): Loaded {
  const kinds = kindsOf(items);
  const largest = TRUCKS[TRUCKS.length - 1];
  for (const truck of TRUCKS) {
    const loaded = truck !== largest && couldTake(truck, items) ? bestLoad(truck, kinds, true) : null;
    if (loaded?.left.length === 0) {
      return loaded;
    }
  }
  return bestLoad(largest, kinds, false);
}

// The earlier plan with what is gone taken out and what is new put in around the rest, or null when loading the truck
// afresh does better: in a smaller truck, with other things left out, or with a load that is clearly shorter.
function keepStanding(previous: LoadPlan, items: readonly LoadItem[], fresh: Loaded): Loaded | null {
  const { truck } = previous;
  const larger = roomOf(truck) - roomOf(fresh.load.truck);
  if (larger > 0) {
    return null;
  }
  const load = new Load(truck, items.length);
  const waiting = new Map(items.map((item) => [item.uid, item]));
  for (const { uid, turn, at } of [...previous.placements].sort((a, b) => a.order - b.order)) {
    const item = waiting.get(uid);
    if (item && load.putBack(item, turn, at)) {
      waiting.delete(uid);
    }
  }
  const left = kindsOf([...waiting.values()]).flatMap((kind) => load.place(kind));
  const keys = (out: LoadItem[]) => out.map(keyOf).sort().join();
  const longer = larger === 0 && load.reach > fresh.load.reach * SLACK + SLACK_INCHES;
  if (keys(left) !== keys(fresh.left) || longer) {
    return null;
  }
  const order = loadingOrder(load.standing);
  return order && { load, order, left };
}

function planOf({ load: { truck, weight, reach }, order, left }: Loaded): LoadPlan {
  const used = total(order.map(({ item }) => item), volumeOf);
  const placements: Placement[] = order.map(({ item, shape, at }, place) => (
    { uid: item.uid, item, at: { ...at }, size: { ...shape.size }, turn: shape.turn, order: place }
  ));
  return {
    truck, placements, leftOut: left, weight, reach,
    usedCuFt: used / CUBIC_INCHES_PER_CU_FT,
    truckCuFt: roomOf(truck) / CUBIC_INCHES_PER_CU_FT,
    fill: used / roomOf(truck),
  };
}

export function packLoad(items: LoadItem[], { previous }: PackOptions = {}): LoadPlan {
  const fresh = loadSmallest(items);
  return planOf((previous && keepStanding(previous, items, fresh)) ?? fresh);
}
