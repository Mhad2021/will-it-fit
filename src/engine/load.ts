// A truck while the crew loads it: what stands where, what each top still carries, and what a spot costs. An item is
// let down from above until it rests, so it never ends up under something that stood there before it. Everything a
// load must respect is checked here, once, before an item is put down: the walls and the roof, the turns an item
// allows, the support under its base, the weight on every item below it and the truck's own limit.

import { turnedSize } from './contract.ts';
import type { LoadItem, TruckSpec, Turn, Vec3 } from './contract.ts';

// The share of an item's base that must rest on the floor or on tops at one height.
export const MIN_SUPPORT = 0.7;
// Pounds. A piano or a safe stands on the floor.
export const FLOOR_ONLY_OVER = 400;

// The height of the lowest carton. Less air than that under the roof takes nothing more.
const LOWEST_CARTON = 13;
// The width of the look at a corner, in inches, below the size of anything.
const SLIVER = 1e-3;
// Weights in floats add up with an error far below this many pounds.
const HAIR = 1e-6;

// What decides where an item goes, in inches of truck length: each inch nearer the door, four sides that all touch
// something, and a base that hangs over its support. The air an item spoils is counted in full. Over some fifty homes,
// more terms than these made no load shorter.
export interface Weights {
  door: number;
  touch: number;
  overhang: number;
}

export const USUAL_WEIGHTS: Weights = { door: 0.075, touch: 3.4, overhang: 8.9 };
// What it costs to stand a mattress anywhere but flat against a side wall: more than any spot along the walls does.
const MATTRESS_ASTRAY = 100;
// Settles a tie between the side walls for a panel.
const PANEL_SIDE = 0.2;

// One way an item may stand.
export interface Shape {
  turn: Turn;
  size: Vec3;
}

// The part of an item's weight, from 0 to 1, that comes down on an item below it, through every layer in between.
interface Share {
  on: Standing;
  part: number;
}

export interface Standing {
  item: LoadItem;
  shape: Shape;
  at: Vec3;
  // The pounds on its top, from every layer above it.
  carried: number;
  under: Share[];
}

interface Spot {
  shape: Shape;
  x: number;
  z: number;
  // Worked out when it is first needed, and again once something was put down against the spot.
  cost: number | null;
}

// Where an item may start: at an edge of something that stands, or at a wall. From `z` the item runs towards the
// passenger's side (1) or back towards the driver's (-1). `top` is the highest top right at the corner, which only
// grows, so a corner under the roof is passed over with one look.
interface Corner {
  x: number;
  z: number;
  way: 1 | -1;
  top: number;
}

// The room an item takes once let down at a spot, and the place in `byTop` of the top it rests on, -1 for the floor.
interface Room {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  on: number;
}

// Something thin and tall that stands along the truck, such as a mattress, a headboard or a boxed TV. It hides whatever
// stands behind it, and the page shows the truck open on the passenger's side, so it goes to the driver's.
export const isPanel = ({ size: { x, y, z } }: Shape) => z <= 12 && y >= 30 && x >= 30;

// The different ways an item may stand: a box with a square base has one, not two.
export function shapesOf(item: LoadItem): Shape[] {
  const shapes: Shape[] = [];
  for (const turn of item.turns) {
    const size = turnedSize(item.size, turn);
    if (!shapes.some(({ size: { x, y, z } }) => x === size.x && y === size.y && z === size.z)) {
      shapes.push({ turn, size });
    }
  }
  return shapes;
}

// How far two spans overlap. 0 when they touch, below 0 when they stand apart.
const overlap = (from: number, to: number, start: number, end: number) => Math.min(to, end) - Math.max(from, start);

// Drops what the spots cost that an item was just put on or against.
function forget(spots: readonly Spot[], { at, shape: { size } }: Standing): void {
  for (const spot of spots) {
    if (spot.cost !== null && overlap(spot.x, spot.x + spot.shape.size.x, at.x, at.x + size.x) >= 0
      && overlap(spot.z, spot.z + spot.shape.size.z, at.z, at.z + size.z) >= 0) {
      spot.cost = null;
    }
  }
}

export class Load {
  readonly truck: TruckSpec;
  // In the order the items were put down.
  readonly standing: Standing[] = [];
  weight = 0;
  reach = 0;

  private readonly weights: Weights;
  // With `walkIn`, an item is only put where the crew can carry it straight in from the door past everything that
  // already stands, so the order they were put down in is an order they can be loaded in.
  private readonly walkIn: boolean;
  // Each spot is checked against every item that stands, some hundred thousand times for one plan, so the edges are
  // kept in flat arrays sorted by top, the highest first: the first one that reaches over a spot is what an item there
  // would rest on, and the ones before it stand beside it.
  private readonly x0: Float64Array;
  private readonly x1: Float64Array;
  private readonly y0: Float64Array;
  private readonly y1: Float64Array;
  private readonly z0: Float64Array;
  private readonly z1: Float64Array;
  private readonly byTop: Standing[] = [];
  private readonly corners: Corner[] = [];
  private readonly known = new Set<number>();

  constructor(truck: TruckSpec, capacity: number, { weights = USUAL_WEIGHTS, walkIn = false } = {}) {
    this.truck = truck;
    this.weights = weights;
    this.walkIn = walkIn;
    const edges = () => new Float64Array(capacity);
    [this.x0, this.x1, this.y0, this.y1, this.z0, this.z1] = [edges(), edges(), edges(), edges(), edges(), edges()];
    this.openCorners(0, 0, truck.inside.width);
  }

  // Puts items of one kind down, each at its cheapest spot, and returns the ones that found none.
  place(items: readonly LoadItem[]): LoadItem[] {
    const shapes = shapesOf(items[0]);
    const spots: Spot[] = [];
    let corner = 0;
    for (const [i, item] of items.entries()) {
      // Each item put down opens corners for the next one.
      for (; corner < this.corners.length; corner += 1) {
        this.addSpots(spots, this.corners[corner], shapes);
      }
      const placed = this.placeOne(item, spots);
      if (!placed) {
        // There is no spot for the others of its kind either.
        return items.slice(i);
      }
      forget(spots, placed);
    }
    return [];
  }

  // Puts an item back where it stood in an earlier plan, when it still rests there.
  putBack(item: LoadItem, turn: Turn, at: Vec3): boolean {
    const shape = { turn, size: turnedSize(item.size, turn) };
    const { x1, y0, z1 } = this.letDown(shape.size, at.x, at.z);
    const { length, width } = this.truck.inside;
    return at.x >= 0 && x1 <= length && at.z >= 0 && z1 <= width && y0 === at.y && this.mayWeigh(item)
      && this.costAt(item, shape, at.x, at.z) < Infinity && this.put(item, shape, at.x, at.z) !== null;
  }

  private mayWeigh(item: LoadItem): boolean {
    return this.weight + item.weight <= this.truck.maxLoad;
  }

  private placeOne(item: LoadItem, spots: readonly Spot[]): Standing | null {
    if (!this.mayWeigh(item)) {
      return null;
    }
    for (;;) {
      const best = this.cheapest(item, spots);
      const placed = best && this.put(item, best.shape, best.x, best.z);
      if (!best || placed) {
        return placed;
      }
      // What stands below cannot take the weight, and will not later either.
      best.cost = Infinity;
    }
  }

  // The cheapest spot, the first one of equals. No spot costs less than its way from the cab with all four sides
  // touching, so most spots near the door need no closer look.
  private cheapest(item: LoadItem, spots: readonly Spot[]): Spot | null {
    const { door, touch } = this.weights;
    let best: Spot | null = null;
    let least = Infinity;
    for (const spot of spots) {
      if (door * (spot.x + spot.shape.size.x) - touch < least) {
        spot.cost ??= this.costAt(item, spot.shape, spot.x, spot.z);
        if (spot.cost < least) {
          best = spot;
          least = spot.cost;
        }
      }
    }
    return best;
  }

  // The spots of a corner, one for each way the kind may stand that goes in between the walls and under the roof.
  private addSpots(spots: Spot[], { x, z: edge, way, top }: Corner, shapes: readonly Shape[]): void {
    const { length, width, height } = this.truck.inside;
    for (const shape of shapes) {
      const { size } = shape;
      const z = way > 0 ? edge : edge - size.z;
      if (top + size.y <= height && x + size.x <= length && z >= 0 && z + size.z <= width) {
        spots.push({ shape, x, z, cost: null });
      }
    }
  }

  // Opens the corners at a distance from the cab: on both sides of two edges, and at both side walls.
  private openCorners(x: number, near: number, far: number): void {
    const { length, width } = this.truck.inside;
    const open = (z: number, way: 1 | -1) => {
      const key = (x * 1024 + z) * 2 + (way > 0 ? 1 : 0);
      if (x < length && !this.known.has(key)) {
        this.known.add(key);
        const { y0 } = this.letDown({ x: SLIVER, y: 0, z: SLIVER }, x, way > 0 ? z : z - SLIVER);
        this.corners.push({ x, z, way, top: y0 });
      }
    };
    for (const z of [near, far]) {
      open(z, 1);
      open(z, -1);
    }
    open(0, 1);
    open(width, -1);
  }

  // Lets an item of this size down at a spot until it rests on the highest top under it.
  private letDown(size: Vec3, x: number, z: number): Room {
    const { x0, x1, y1, z0, z1, byTop } = this;
    const xe = x + size.x;
    const ze = z + size.z;
    let on = 0;
    while (on < byTop.length && !(x0[on] < xe && x1[on] > x && z0[on] < ze && z1[on] > z)) {
      on += 1;
    }
    const floor = on === byTop.length;
    const y = floor ? 0 : y1[on];
    return { x0: x, x1: xe, y0: y, y1: y + size.y, z0: z, z1: ze, on: floor ? -1 : on };
  }

  // What it costs to stand an item at a spot between the walls, in inches of truck length, and Infinity where it cannot
  // stand.
  private costAt(item: LoadItem, shape: Shape, x: number, z: number): number {
    const { turn, size } = shape;
    const { height, width } = this.truck.inside;
    const { door, touch, overhang } = this.weights;
    const room = this.letDown(size, x, z);
    if (room.y1 > height || (room.y0 > 0 && item.weight > FLOOR_ONLY_OVER)) {
      return Infinity;
    }
    const base = size.x * size.z;
    const held = room.on < 0 ? base : this.heldArea(room);
    if (held < MIN_SUPPORT * base) {
      return Infinity;
    }
    const touched = this.touchedArea(room);
    if (touched < 0) {
      return Infinity;
    }
    // Where nothing may stand on the item, or too little height is left, the air above it is lost.
    const above = height - room.y1;
    const spoiled = item.bears > 0 && above >= LOWEST_CARTON ? 0 : above * base / (height * width);
    const astray = item.group === 'mattress' && !this.flatOnWall(turn, room) ? MATTRESS_ASTRAY : 0;
    const side = isPanel(shape) ? PANEL_SIDE * z / width : 0;
    return spoiled + astray + side + door * room.x1 - touch * touched / (2 * size.y * (size.x + size.z))
      + overhang * (1 - held / base);
  }

  // The part of a base that rests on tops at the height it came to, or 0 when one of them carries nothing more.
  private heldArea(room: Room): number {
    const { y1, byTop } = this;
    let area = 0;
    for (let i = room.on; i < byTop.length && y1[i] === room.y0; i += 1) {
      const held = this.areaOn(room, i);
      if (held > 0 && byTop[i].item.bears <= byTop[i].carried) {
        return 0;
      }
      area += held;
    }
    return area;
  }

  // The part of a base that lies over the standing item `i`.
  private areaOn(room: Room, i: number): number {
    const along = overlap(room.x0, room.x1, this.x0[i], this.x1[i]);
    const across = overlap(room.z0, room.z1, this.z0[i], this.z1[i]);
    return along > 0 && across > 0 ? along * across : 0;
  }

  // How much of the four sides of an item touches a wall or an item beside it, or -1 when the crew cannot walk in.
  private touchedArea({ x0, x1, y0, y1, z0, z1 }: Room): number {
    const { byTop } = this;
    const walls = (x0 === 0 ? z1 - z0 : 0) + (z0 === 0 ? x1 - x0 : 0) + (z1 === this.truck.inside.width ? x1 - x0 : 0);
    let area = walls * (y1 - y0);
    // Only what is higher than the resting height stands beside the spot.
    for (let i = 0; i < byTop.length && this.y1[i] > y0; i += 1) {
      const across = overlap(z0, z1, this.z0[i], this.z1[i]);
      if (across < 0 || this.y0[i] >= y1) {
        continue;
      }
      if (this.walkIn && across > 0 && this.x0[i] >= x1) {
        return -1;
      }
      const along = overlap(x0, x1, this.x0[i], this.x1[i]);
      if (along >= 0) {
        area += (along + across) * overlap(y0, y1, this.y0[i], this.y1[i]);
      }
    }
    return area;
  }

  // Whether a mattress stands flat against a side wall, or against another one that does.
  private flatOnWall(turn: Turn, { x0, x1, y0, z0, z1 }: Room): boolean {
    if (turn !== 'onSide' || y0 > 0) {
      return false;
    }
    return z0 === 0 || z1 === this.truck.inside.width || this.standing.some(({ item, shape, at }) => (
      item.group === 'mattress' && shape.turn === 'onSide' && overlap(x0, x1, at.x, at.x + shape.size.x) > 0
      && (at.z === z1 || at.z + shape.size.z === z0)
    ));
  }

  // Puts an item down when everything below it, in every layer, can take its part of the weight.
  private put(item: LoadItem, shape: Shape, x: number, z: number): Standing | null {
    const room = this.letDown(shape.size, x, z);
    const under = room.on < 0 ? [] : this.sharesOf(room);
    if (under.some(({ on, part }) => on.carried + part * item.weight > on.item.bears + HAIR)) {
      return null;
    }
    under.forEach(({ on, part }) => {
      on.carried += part * item.weight;
    });
    const placed: Standing = { item, shape, at: { x, y: room.y0, z }, carried: 0, under };
    this.stand(placed, room);
    return placed;
  }

  // The items a base rests on share the weight by the area each one holds, and hand it on to what is below them.
  private sharesOf(room: Room): Share[] {
    const { y1, byTop } = this;
    const held = this.heldArea(room);
    const shares = new Map<Standing, number>();
    const add = (on: Standing, part: number) => shares.set(on, (shares.get(on) ?? 0) + part);
    for (let i = room.on; i < byTop.length && y1[i] === room.y0; i += 1) {
      const part = this.areaOn(room, i) / held;
      if (part > 0) {
        add(byTop[i], part);
        byTop[i].under.forEach((below) => add(below.on, part * below.part));
      }
    }
    return [...shares].map(([on, part]) => ({ on, part }));
  }

  // Files an item under its top, so the arrays stay sorted.
  private stand(placed: Standing, room: Room): void {
    const count = this.byTop.length;
    let i = 0;
    while (i < count && this.y1[i] > room.y1) {
      i += 1;
    }
    for (const edge of ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'] as const) {
      this[edge].copyWithin(i + 1, i, count);
      this[edge][i] = room[edge];
    }
    this.byTop.splice(i, 0, placed);
    this.standing.push(placed);
    this.weight += placed.item.weight;
    this.reach = Math.max(this.reach, room.x1);
    for (const corner of this.corners) {
      const covered = corner.x >= room.x0 && corner.x < room.x1
        && (corner.way > 0 ? corner.z >= room.z0 && corner.z < room.z1 : corner.z > room.z0 && corner.z <= room.z1);
      if (covered) {
        corner.top = Math.max(corner.top, room.y1);
      }
    }
    this.openCorners(room.x0, room.z0, room.z1);
    this.openCorners(room.x1, room.z0, room.z1);
  }
}
