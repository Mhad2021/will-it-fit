// The piece of street the truck is parked on, cut out like a slice of cake: asphalt, a curb, a strip of sidewalk and a
// little lawn, with the layers of the ground showing at the cut. It is drawn once, for the longest truck, and its rear
// end slides up to the truck there is.

import type { BufferAttribute, BufferGeometry } from 'three';
import { seeded } from './materials.ts';
import { Model } from './models/kit.ts';
import type { Pair, Triple } from './models/solids.ts';
import { bend, roundedBox, warp } from './models/solids.ts';
import {
  ASPHALT, BLUE_PAINT, BRASS, CHROME, CONCRETE, CURBSTONE, ENAMEL, GRAIN, GRASS, GRAVEL, IRON, LEAF, ORANGE_PAINT, paintOf, PINE, RED_PAINT,
  RUBBER, shade, SOIL, WHITE_PAINT, YELLOW_PAINT,
} from './palette.ts';
import { RAMP } from './truck/box.ts';

// The edges of the slab, and the lines between its strips, across the street from the far lane to the lawn.
export const FAR = -152;
export const CURB = 15;
const WALK = 21;
const LAWN = 82;
export const NEAR = 128;
// The top of the sidewalk over the road.
export const STEP = 6;
export const FRONT_END = 110;
const REAR_END = -454;
const DEPTH = 19;
// The rear end keeps its rounded corners over this length while the rest is trimmed.
const END = 20;

const ROUND = 13;

// A strip of the slab as seen from above. The outer strips have round corners.
function strip(from: number, to: number, { near = false, far = false, inset = 0 }: { near?: boolean; far?: boolean; inset?: number } = {}): Pair[] {
  const [left, right] = [REAR_END + inset, FRONT_END - inset];
  const [low, high] = [far ? from + inset : from, near ? to - inset : to];
  const corner = (x: number, z: number, start: number): Pair[] => Array.from({ length: 7 }, (_, i): Pair => {
    const turn = start + (i / 6) * (Math.PI / 2);
    return [x + Math.cos(turn) * ROUND, z + Math.sin(turn) * ROUND];
  });
  return [
    ...(near ? corner(right - ROUND, high - ROUND, 0) : [[right, high] as Pair]),
    ...(near ? corner(left + ROUND, high - ROUND, Math.PI / 2) : [[left, high] as Pair]),
    ...(far ? corner(left + ROUND, low + ROUND, Math.PI) : [[left, low] as Pair]),
    ...(far ? corner(right - ROUND, low + ROUND, Math.PI * 1.5) : [[right, low] as Pair]),
  ];
}

function ground(m: Model): void {
  const layer = (finish: typeof SOIL, outline: Pair[], from: number, to: number) => m.plate(finish, outline, [0, (from + to) / 2, 0], {
    depth: to - from, plane: 'plan', bevel: 0.6,
  });
  layer(SOIL, strip(FAR, NEAR, { near: true, far: true, inset: 1.6 }), -DEPTH, -7.6);
  layer(GRAVEL, strip(FAR, CURB + 2, { far: true, inset: 0.7 }), -7.8, -3.4);
  layer(ASPHALT, strip(FAR, CURB + 1, { far: true }), -3.6, 0);
  layer(shade(SOIL, 1.18), strip(CURB + 1, NEAR, { near: true, inset: 1 }), -7.8, STEP - 4);
  layer(CURBSTONE, strip(CURB, WALK), -4, STEP);
  layer(CONCRETE, strip(WALK + 0.4, LAWN), STEP - 4.2, STEP - 0.05);
  layer(GRASS, strip(LAWN + 0.3, NEAR, { near: true }), STEP - 4.2, STEP + 0.5);
}

// Something small that is on the slab or not at all: where it is, and how it is drawn.
interface Detail {
  x: number;
  draw: (m: Model) => void;
}

function stones(random: () => number): Detail[] {
  return Array.from({ length: 74 }, (_, i): Detail => {
    const x = REAR_END + 20 + random() * (FRONT_END - REAR_END - 40);
    const [r, y, tone, near] = [0.7 + random() * 1.5, -DEPTH + 2 + random() * 9, 0.8 + random() * 0.4, i % 3 !== 0];
    return { x: x - r, draw: (m) => m.ball(shade(GRAVEL, tone), [r * 1.4, r, r], [x, y, near ? NEAR - 2 : FAR + 2], { sides: 7 }) };
  });
}

function markings(): Detail[] {
  const details: Detail[] = [];
  const mark = (finish: typeof SOIL, size: Triple, at: Triple) => details.push({ x: at[0] - size[0] / 2, draw: (m) => m.box(finish, size, at) });
  for (let x = FRONT_END - 40; x > REAR_END; x -= 74) {
    mark({ ...YELLOW_PAINT, rough: 0.8 }, [40, 0.12, 3.4], [x - 10, 0, FAR + 22]);
  }
  // The joints of the sidewalk, and the curb's.
  for (let x = FRONT_END - 34; x > REAR_END; x -= 61) {
    mark(shade(CONCRETE, 0.7), [0.7, 0.14, LAWN - WALK - 0.6], [x, STEP - 0.1, (LAWN + WALK) / 2]);
    mark(shade(CURBSTONE, 0.7), [0.6, STEP, 0.3], [x + 20, 0.1, CURB - 0.1]);
    mark(shade(CURBSTONE, 0.7), [0.6, 0.12, WALK - CURB], [x + 20, STEP - 0.05, (CURB + WALK) / 2]);
  }
  return details;
}

// Grass in tufts along the lawn, thicker at its edges, and a few daisies.
function lawn(random: () => number): Detail[] {
  const tufts = Array.from({ length: 620 }, (_, i): Detail => {
    const x = REAR_END + 8 + random() * (FRONT_END - REAR_END - 16);
    const edge = i % 3 === 0;
    const z = edge ? LAWN + 0.8 + random() * 2 : LAWN + 3 + random() * (NEAR - LAWN - 6);
    const tone = shade(GRASS, 0.82 + random() * 0.5);
    const [tall, turn] = [1.5 + random() * (edge ? 2 : 2.7), random() * Math.PI];
    const [dx, dz] = [Math.cos(turn) * 0.55, Math.sin(turn) * 0.55];
    const [tx, tz] = [(random() - 0.5) * 1.6, (random() - 0.5) * 1.6];
    const point = (px: number, py: number, pz: number) => [x + px, STEP + 0.3 + py, z + pz];
    return {
      x, draw: (m) => m.add({ ...tone, grain: 0 }, {
        position: [...point(-dx, 0, -dz), ...point(dx, 0, dz), ...point(tx, tall, tz), ...point(dx, 0, dz), ...point(-dx, 0, -dz), ...point(tx, tall, tz)],
        normal: Array.from({ length: 6 }, () => [0, 1, 0]).flat(), uv: Array.from({ length: 12 }, () => 0), index: [0, 1, 2, 3, 4, 5], height: 0,
      }),
    };
  });
  const daisies = Array.from({ length: 26 }, (): Detail => {
    const [x, z] = [REAR_END + 14 + random() * (FRONT_END - REAR_END - 30), LAWN + 6 + random() * (NEAR - LAWN - 12)];
    return {
      x, draw: (m) => m.cylinder({ ...LEAF, grain: 0 }, [0.14, 2], [x, STEP + 0.3, z], { sides: 4 }).cylinder(ENAMEL, [0.95, 0.3], [x, STEP + 2.2, z], { sides: 9 })
        .ball(YELLOW_PAINT, [0.42, 0.3, 0.42], [x, STEP + 2.4, z], { sides: 6 }),
    };
  });
  return [...tufts, ...daisies];
}

// The long joint beside the curb, a drain in the gutter by the cab, and a manhole behind the lane.
function ironwork(m: Model): void {
  m.box(shade(CONCRETE, 0.76), [FRONT_END - REAR_END - 1, 0.12, 0.5], [(FRONT_END + REAR_END) / 2, STEP - 0.1, WALK + 0.4], { cell: 4000 });
  m.box(IRON, [22, 0.3, 7], [86, 0, CURB - 4.4], { r: 0.1 });
  for (let i = 0; i < 7; i += 1) {
    m.box(shade(IRON, 0.35), [1.3, 0.34, 5], [78 + i * 2.7, 0.02, CURB - 4.4]);
  }
  m.cylinder(shade(IRON, 1.2), [12, 0.35], [84, 0, FAR + 52], { sides: 32, round: 0.1 });
  m.cylinder(shade(IRON, 0.7), [9.4, 0.4], [84, 0.03, FAR + 52], { sides: 28, round: 0.1 });
}

// What stands still on it: a hydrant and a letterbox, up by the cab where nothing is loaded.
function furniture(m: Model): void {
  const [hx, hz] = [96, 27];
  const red = shade(ORANGE_PAINT, 0.96);
  m.cylinder(red, [4.6, 1.4], [hx, STEP - 0.1, hz], { sides: 20, round: 0.4 });
  m.turned(red, [[3.3, 0], [3.3, 13], [4, 13.4], [4, 15], [3.4, 15.6], [2.9, 18], [1.4, 19.6], [0, 20]], [hx, STEP + 1, hz], { sides: 20 });
  m.cylinder(CHROME, [1, 1.6], [hx, STEP + 20.6, hz], { sides: 6 });
  m.cylinder(red, [1.9, 9.6], [hx, STEP + 9, hz], { axis: 'x', sides: 14, round: 0.3 });
  m.cylinder(CHROME, [1.3, 10.6], [hx, STEP + 9.6, hz], { axis: 'x', sides: 10, round: 0.2 });
  m.cylinder(red, [2.3, 5], [hx, STEP + 7.6, hz + 3], { axis: 'z', sides: 14, round: 0.3 });
  const [bx, bz] = [92, 103];
  m.box(PINE, [3.4, 40, 3.4], [bx, STEP, bz], { r: 0.4 });
  m.box(PINE, [3, 3, 15], [bx, STEP + 34, bz + 2.4], { r: 0.4 });
  const roofed = warp(roundedBox([8, 9.4, 19], { r: 0, cell: 1.4 }), ([x, y, z]) => (y > 0 ? [x * Math.sqrt(Math.max(0, 1 - (y / 5.2) ** 2)), y, z] : [x, y, z]));
  m.add(paintOf('#2B7F83', 0.4), { ...roofed, height: 9.4 }, [bx, STEP + 37, bz + 3]);
  m.box(shade(BLUE_PAINT, 0.6), [6.4, 6.6, 0.3], [bx, STEP + 37.6, bz + 12.6], { r: 0.1 });
  m.box(BRASS, [1.4, 1, 0.6], [bx, STEP + 43, bz + 12.9], { r: 0.2 });
  m.box(RED_PAINT, [0.5, 6, 1.2], [bx - 4.4, STEP + 41, bz + 6], { r: 0.1 });
  m.box(RED_PAINT, [0.5, 2.6, 4], [bx - 4.4, STEP + 45, bz + 7], { r: 0.1 });
}

export interface Street {
  // The slab, and the small things on it.
  slab: BufferGeometry;
  details: BufferGeometry;
  // Trims the street so it ends this far behind the origin.
  setRear: (x: number) => void;
}

export function street(): Street {
  const m = new Model();
  ground(m);
  ironwork(m);
  furniture(m);
  const slab = m.cast({ shaded: false });
  const position = slab.getAttribute('position') as BufferAttribute;
  const uv = slab.getAttribute('uv') as BufferAttribute;
  const [drawn, grain] = [Float32Array.from(position.array), Float32Array.from(uv.array)];

  // Drawn from the cab back, so a street of any length needs the first so many of them.
  const random = seeded(11);
  const small = new Model();
  const ends = [...stones(random), ...markings(), ...lawn(random)].sort((a, b) => b.x - a.x).map(({ x, draw }) => {
    draw(small);
    return { x, end: small.drawn };
  });
  const details = small.cast({ shaded: false });

  const setRear = (rear: number) => {
    for (let i = 0; i < position.count; i += 1) {
      const x = drawn[i * 3];
      const to = x <= REAR_END + END ? x + rear - REAR_END : Math.max(x, rear + END);
      position.array[i * 3] = to;
      // The grain stays where it is on the ground and is trimmed with it.
      uv.array[i * 2] = grain[i * 2] + to - x;
    }
    position.needsUpdate = true;
    uv.needsUpdate = true;
    const last = ends.findIndex(({ x }) => x < rear + 5);
    details.setDrawRange(0, last < 0 ? Infinity : last === 0 ? 0 : ends[last - 1].end);
  };
  setRear(REAR_END);
  return { slab, details, setRear };
}

// What the crew brought, on the last of the curb behind the truck: cones around the ramp, a hand truck and a stack of
// folded blankets in the page's own blue. It moves with the rear door.
export function crewKit(): BufferGeometry {
  const m = new Model();
  const cone = (x: number, z: number) => {
    m.box(RUBBER, [11, 1.2, 11], [x, 0, z], { r: 0.5 });
    m.turned(ORANGE_PAINT, [[4, 0], [3.1, 6]], [x, 1.1, z], { sides: 18 });
    m.turned(WHITE_PAINT, [[3.1, 0], [2.4, 4.4]], [x, 7.1, z], { sides: 18 });
    m.turned(ORANGE_PAINT, [[2.4, 0], [1.1, 8.4], [0.7, 8.9], [0, 9]], [x, 11.5, z], { sides: 18 });
  };
  cone(-RAMP - 6, -106);
  cone(-RAMP - 10, 2);
  const corner = -RAMP - 8;
  const blanket = { ...paintOf('#2B518C', 0.95), grain: GRAIN.cloth };
  for (let i = 0; i < 6; i += 1) {
    const [dx, turn] = [((i * 3) % 4) * 0.5 - 0.8, ((i * 5) % 7) - 3];
    m.pad(shade(blanket, i % 2 ? 1.2 : 0.96), [20, 3.2, 15], [corner + dx, STEP + i * 2.8, 42], { r: 1.3, puff: 0.7, turn: [0, turn, 0] });
    m.box(ORANGE_PAINT, [20.3, 0.3, 0.5], [corner + dx, STEP + 1.4 + i * 2.8, 49.6], { r: 0.1, turn: [0, turn, 0] });
  }
  // The hand truck stands by them.
  m.within([corner + 1, STEP, 70], [0, 24, 0], () => {
    const steel = paintOf('#2B7F83', 0.35);
    for (const x of [-1, 1]) {
      m.tube(steel, bend([[x * 6.4, 2, 0], [x * 6.4, 46, -1], [x * 3.4, 51, -5], [0, 51.4, -6]], 5, 5), 0.85, { sides: 9 });
      m.cylinder(RUBBER, [4.6, 2.2], [x * 9.4, 0, -4], { axis: 'x', sides: 24, round: 0.6 });
      m.cylinder(WHITE_PAINT, [2.5, 2.4], [x * 9.4, 2.1, -4], { axis: 'x', sides: 18, round: 0.3 });
      m.rod(steel, [[x * 6.4, 14, 0], [x * 7.6, 4.6, -4]], 0.6, { sides: 7 });
    }
    m.rod(IRON, [[-9, 4.6, -4], [9, 4.6, -4]], 0.6, { sides: 8 });
    for (const y of [13, 24, 35]) {
      m.box(steel, [12.6, 1.4, 0.8], [0, y, 0], { r: 0.3 });
    }
    m.box(CHROME, [15, 0.6, 8.4], [0, 0.2, 4.2], { r: 0.2 });
    m.box(steel, [13, 5, 0.6], [0, 0.6, 0.4], { r: 0.2 });
  });
  return m.cast({ floor: false });
}
