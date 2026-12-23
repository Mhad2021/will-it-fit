// The cargo box: a floor of boards, a lined wall on the driver's side and at the cab, the frame around the open side and
// the rear door, and the roof, which is a piece of its own so the view from above can take it off. Drawn for the 15 ft
// truck, in the scene's own place: the box begins at x = 0, the passenger's side is the plane z = 0.

import { printed } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import {
  ALUMINIUM, BIRCH, CHROME, DECK as BOARDS, GRAIN, IRON, LACQUER, OAK, ORANGE_PAINT, paintOf, PLASTIC, print, RED_PAINT, RUBBER, shade, STEEL,
  WHITE_PAINT,
} from '../palette.ts';
import { Model } from '../models/kit.ts';
import { curve } from '../models/solids.ts';
import type { Triple } from '../models/solids.ts';
import { DECK, DRAWN } from './stretch.ts';

const { length: L, height: H, width: W } = DRAWN;
const TOP = DECK + H;
const AMBER: Finish = { color: '#FFA63A', rough: 0.2, metal: 0, grain: GRAIN.plain };
const LINING: Finish = { color: '#EFE6D2', rough: 0.75, metal: 0, grain: GRAIN.plain };
// Long pieces are never cut into cells, so they stretch evenly.
const LONG = { cell: 4000 };

function floor(m: Model): void {
  const boards = 15;
  for (let i = 0; i < boards; i += 1) {
    const wide = W / boards;
    m.box(shade(BOARDS, 0.92 + ((i * 7) % 5) * 0.04), [L + 3, 1.3, wide - 0.28], [-L / 2 - 0.8, DECK - 1.3, -W + wide * (i + 0.5)], { ...LONG, r: 0.12 });
  }
  m.box(shade(BOARDS, 0.4), [L + 3, 0.8, W], [-L / 2 - 0.8, DECK - 2, -W / 2], LONG);
  for (let i = 0; i < 9; i += 1) {
    m.box(IRON, [3, 4.4, W], [-8 - (i * (L - 14)) / 8, DECK - 6.4, -W / 2], LONG);
  }
}

function walls(m: Model): void {
  // The driver's side and the cab end: cream outside, lined and slatted inside.
  m.box(WHITE_PAINT, [L + 5.6, H + 9, 1.5], [-L / 2, DECK - 6, -W - 1.85], { ...LONG, r: 0.7 });
  m.box(LINING, [L, H, 1.1], [-L / 2, DECK, -W - 0.55], LONG);
  m.box(WHITE_PAINT, [1.5, H + 9, W + 5], [2.05, DECK - 6, -W / 2], { ...LONG, r: 0.7 });
  m.box(LINING, [1.3, H, W], [0.65, DECK, -W / 2], LONG);
  for (const y of [6, 38, 70]) {
    m.box(OAK, [L - 1, 3.6, 0.7], [-L / 2, DECK + y, -W + 0.12], { ...LONG, r: 0.2 });
    m.box(OAK, [0.7, 3.6, W - 1], [-0.12, DECK + y, -W / 2], { ...LONG, r: 0.2 });
  }
}

// The rails and posts around the opening on the curb side, and the ones across from them.
function frame(m: Model): void {
  m.box(WHITE_PAINT, [L + 8, 5, 5], [-L / 2 - 0.4, TOP - 0.6, 1.4], { ...LONG, r: 1.3, seg: 2 });
  m.box(shade(ALUMINIUM, 0.8), [L, 1.1, 1.6], [-L / 2, TOP - 1.5, 2.4], LONG);
  m.box(ORANGE_PAINT, [L + 7, 7.6, 3.2], [-L / 2 - 0.4, DECK - 7.4, 1.7], { ...LONG, r: 0.7, seg: 2 });
  m.box(ORANGE_PAINT, [L + 7, 7.6, 1.4], [-L / 2 - 0.4, DECK - 7.4, -W - 3], { ...LONG, r: 0.5 });
  m.box(WHITE_PAINT, [L + 8, 4, 3], [-L / 2 - 0.4, TOP, -W - 1.6], { ...LONG, r: 1.2, seg: 2 });
  for (const [x, wide] of [[1, 5], [-L - 1.6, 4.4]]) {
    m.box(WHITE_PAINT, [wide, H + 9, 4.6], [x, DECK - 6, 1.2], { ...LONG, r: 1.2, seg: 2 });
    m.box(WHITE_PAINT, [wide, H + 9, 3.4], [x, DECK - 6, -W - 1.4], { ...LONG, r: 1.2, seg: 2 });
    for (const y of [DECK - 7.8, TOP - 0.4]) {
      m.box(ORANGE_PAINT, [wide + 1, 5.4, 5.6], [x, y, 1.4], { r: 1.5, seg: 2 });
      m.box(ORANGE_PAINT, [wide + 1, 5.4, 4.4], [x, y, -W - 1.4], { r: 1.5, seg: 2 });
    }
  }
  // Three lamps on the brow of the box, seen over the cab.
  for (const z of [-W / 2 - 22, -W / 2, -W / 2 + 22]) {
    m.box(AMBER, [1.2, 1.8, 4.6], [3.4, TOP - 1, z], { r: 0.5, seg: 2 });
  }
}

// The rear: a sill with a grip plate, the header, and the last slats of the door rolled up under it.
function door(m: Model): void {
  const x = -L - 1.6;
  m.box(STEEL, [5, 6.4, W + 2], [x, DECK - 6.4, -W / 2], { ...LONG, r: 0.6 });
  m.box(shade(ALUMINIUM, 0.9), [4.4, 0.4, W], [x + 0.2, DECK - 0.2, -W / 2], LONG);
  m.box(WHITE_PAINT, [4.4, 5, W + 4], [x, TOP - 0.6, -W / 2], { ...LONG, r: 1.2, seg: 2 });
  for (const z of [-W / 2 - 9, -W / 2, -W / 2 + 9]) {
    m.box(RED_PAINT, [1, 1.7, 4.6], [x - 2.1, TOP + 1, z], { r: 0.5, seg: 2 });
  }
  const slat = shade(WHITE_PAINT, 0.95);
  m.box(slat, [1.4, 6.6, W - 1], [x - 0.4, TOP - 7, -W / 2], { ...LONG, r: 0.3 });
  m.box(slat, [1.4, 5, W - 1], [x + 0.2, TOP - 2.2, -W / 2], { ...LONG, r: 0.3 });
  m.box(RUBBER, [1.2, 1.4, W - 1], [x - 0.4, TOP - 8, -W / 2], { ...LONG, r: 0.3 });
  m.box(CHROME, [0.9, 2.2, 7], [x - 1.4, TOP - 5.4, -W / 2], { r: 0.4 });
  for (const z of [-0.7, -W + 0.7]) {
    m.box(shade(ALUMINIUM, 0.75), [2, H - 1, 1.2], [x + 1, DECK, z], LONG);
  }
  // The strap the crew pulls it down by.
  const strap: Triple[] = [[x - 1.6, TOP - 7, -W / 2 + 14], [x - 2.2, TOP - 15, -W / 2 + 14.6], [x - 1.8, TOP - 22, -W / 2 + 13.6]];
  m.tube(ORANGE_PAINT, curve(strap, 8), 0.55, { sides: 6 });
  m.ball(ORANGE_PAINT, [0.9, 1.4, 0.9], [x - 1.8, TOP - 24.4, -W / 2 + 13.6], { sides: 8 });
}

export function boxModel(): Model {
  const m = new Model();
  floor(m);
  walls(m);
  frame(m);
  door(m);
  return m;
}

export function roofModel(): Model {
  const m = new Model();
  m.box(WHITE_PAINT, [L + 5, 2.6, W + 1.4], [-L / 2 - 0.2, TOP + 1.8, -W / 2 - 0.4], { ...LONG, r: 0.9, seg: 2 });
  m.box(shade(LINING, 1.02), [L + 1, 0.8, W + 1], [-L / 2, TOP + 1.1, -W / 2], LONG);
  for (let i = 0; i < 9; i += 1) {
    m.box(WHITE_PAINT, [3, 0.9, W - 5], [-10 - (i * (L - 20)) / 8, TOP + 3.9, -W / 2], { ...LONG, r: 0.5 });
    m.box(BIRCH, [1.8, 1.2, W - 1], [-10 - (i * (L - 20)) / 8, TOP, -W / 2], LONG);
  }
  return m;
}

// The lamp under the roof, a strip along the middle.
export function lampModel(): Model {
  const m = new Model();
  m.box(paintOf('#FFF4DC', 0.3), [L * 0.8, 0.9, 5], [-L / 2, TOP - 0.7, -W / 2], { ...LONG, r: 0.3 });
  m.box(ALUMINIUM, [L * 0.8 + 2, 0.5, 6.4], [-L / 2, TOP + 0.2, -W / 2], LONG);
  return m;
}

export const RAMP = 98;

// The ramp, lying along -x from its hinge, with treads across it and a kerb at each side.
export function rampModel(): Model {
  const m = new Model();
  const wide = 38;
  m.box(shade(ALUMINIUM, 0.95), [RAMP, 1.2, wide], [-RAMP / 2, -1.6, 0], { r: 0.4 });
  for (const z of [-1, 1]) {
    m.box(ALUMINIUM, [RAMP - 1, 3.6, 1.6], [-RAMP / 2, -2, (z * wide) / 2], { r: 0.6, seg: 2 });
  }
  const treads = 26;
  for (let i = 0; i < treads; i += 1) {
    m.box(shade(ALUMINIUM, i % 2 ? 1.06 : 0.82), [1.5, 0.5, wide - 3], [-3 - (i * (RAMP - 7)) / (treads - 1), -0.5, 0], { r: 0.2 });
  }
  m.box(ORANGE_PAINT, [3, 1, wide], [-RAMP + 1.6, -1.3, 0], { r: 0.4 });
  for (const z of [-12, 12]) {
    m.box(LACQUER, [4, 1.4, 3], [1, -1, z], { r: 0.4 });
  }
  m.box(PLASTIC, [3, 1, wide - 2], [-1.4, -2.4, 0]);
  return m;
}

// The numbers of the tape measure on the rail and beside the track on the wall: feet from the cab, one every two. They
// stand in pairs, so the first so many are the ones a box of a given length needs.
export function numeralsModel(): Model {
  const m = new Model();
  for (let i = 0; i < 13; i += 1) {
    const part: [number, number, number, number] = [(i + 0.05) / 13, 0.06, (i + 0.95) / 13, 0.94];
    m.label(print('#FFFFFF', 0.5), printed('feetLight', part), [-24 * (i + 1) + 3.6, DECK - 4.4, 3.38], { size: [5.6, 4.6] });
    m.label(LINING, printed('feet', part), [-24 * (i + 1) + 4.4, DECK + 31, -W + 0.03], { size: [7.6, 6.2] });
  }
  return m;
}
