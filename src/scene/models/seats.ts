// Seats: the sofas and the parts of a sectional, chairs, stools and an ottoman, in the manner of the 1960s: slim arms,
// deep cushions, tapered walnut legs.

import type { Size } from '../../engine/contract.ts';
import type { Finish } from '../palette.ts';
import {
  BLUSH, BRASS, CHARCOAL, CHROME, COGNAC, CREAM, DUSK, IRON, MUSTARD, OAK, OAT, PLASTIC, RUST, SAGE, shade, STEEL, TEAL, WALNUT,
} from '../palette.ts';
import type { Model } from './kit.ts';
import { roundedBox, warp } from './solids.ts';
import type { Draw } from './types.ts';

// Four tapered legs under a frame, leaning outward a little, with their feet inside the footprint.
export function legs(m: Model, finish: Finish, { l, w, h, r = 1.15, lean = 1.6, inset = 2 }: {
  l: number; w: number; h: number; r?: number; lean?: number; inset?: number;
}): void {
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const [fx, fz] = [x * (l / 2 - inset), z * (w / 2 - inset)];
      m.rod(finish, [[fx, 0, fz], [fx - x * lean, h, fz - z * lean * 0.6]], r * 0.6, { end: r, sides: 10 });
    }
  }
}

interface Couch {
  cloth: Finish;
  accent: Finish;
  seats: number;
  // Which ends have an arm.
  arms: { left: boolean; right: boolean };
}

function couch(m: Model, { l, h, w }: Size, { cloth, accent, seats, arms }: Couch): void {
  const arm = 5.4;
  const [left, right] = [-l / 2 + (arms.left ? arm : 0.4), l / 2 - (arms.right ? arm : 0.4)];
  const [middle, inner] = [(left + right) / 2, right - left];
  legs(m, WALNUT, { l: l - 3, w: w - 3, h: 6.4 });
  m.box(WALNUT, [l - 1.2, 2.2, w - 2], [0, 6, 0], { r: 0.6 });
  m.box(shade(cloth, 0.94), [l - 0.8, 4.4, w - 1.4], [0, 8, 0], { r: 1.4, seg: 2 });
  m.box(cloth, [l - 0.4, h - 8.4, 5.4], [0, 8.4, -w / 2 + 2.9], { r: 2.2, seg: 2, turn: [-1.5, 0, 0] });
  const rest = Math.min(23.6, h - 10);
  for (const [on, x] of [[arms.left, -1], [arms.right, 1]] as const) {
    if (on) {
      m.box(cloth, [arm, rest - 8, w - 0.6], [x * (l / 2 - arm / 2), 8, 0], { r: 2.1, seg: 2 });
    }
  }
  const each = inner / seats;
  for (let i = 0; i < seats; i += 1) {
    const x = left + each * (i + 0.5);
    m.pad(cloth, [each - 0.35, 6.6, w - 8.6], [x, 12, 3.4], { r: 2, puff: 1 });
    m.pad(shade(cloth, 1.03), [each - 0.5, h - 18.4, 7.2], [x, 17.6, -w / 2 + 8.4], { r: 2.4, puff: 1.7, turn: [-9, 0, 0] });
  }
  m.pad(accent, [13.5, 13, 4.6], [middle + inner / 2 - 8.4, 18.6, -w / 2 + 15.4], { r: 1.6, puff: 1.9, turn: [-20, -14, 5] });
}

const sofa: Draw = (m, size) => couch(m, size, { cloth: MUSTARD, accent: CREAM, seats: 3, arms: { left: true, right: true } });
const loveseat: Draw = (m, size) => couch(m, size, { cloth: DUSK, accent: MUSTARD, seats: 2, arms: { left: true, right: true } });
const sectionalLong: Draw = (m, size) => couch(m, size, { cloth: OAT, accent: RUST, seats: 3, arms: { left: true, right: false } });

// The chaise lies along its length: a back at one end, an arm along the far side, one long cushion.
const sectionalChaise: Draw = (m, { l, h, w }) => {
  legs(m, WALNUT, { l: l - 3, w: w - 3, h: 6.4 });
  m.box(WALNUT, [l - 1.2, 2.2, w - 2], [0, 6, 0], { r: 0.6 });
  m.box(shade(OAT, 0.94), [l - 0.8, 4.4, w - 1.4], [0, 8, 0], { r: 1.4, seg: 2 });
  m.box(OAT, [5.4, h - 8.4, w - 0.4], [l / 2 - 2.9, 8.4, 0], { r: 2.2, seg: 2 });
  m.box(OAT, [l - 26, 15.4, 5.2], [12.6, 8, -w / 2 + 2.8], { r: 2.1, seg: 2 });
  m.pad(OAT, [l - 6.4, 6.6, w - 6.4], [-2.8, 12, 2.8], { r: 2, puff: 1 });
  m.pad(shade(OAT, 1.03), [7.2, h - 18.4, w - 7], [l / 2 - 8.6, 17.6, 2.6], { r: 2.4, puff: 1.7, turn: [0, 0, -9] });
  m.pad(RUST, [4.6, 13, 13.5], [l / 2 - 15, 18.4, 8], { r: 1.6, puff: 1.9, turn: [0, 16, -20] });
};

const armchair: Draw = (m, { l, h, w }) => {
  legs(m, WALNUT, { l: l - 5, w: w - 5, h: 8.4, r: 1.25, lean: 2.4 });
  m.box(TEAL, [l - 5, 6, w - 4], [0, 8, 1.4], { r: 2.4, seg: 2 });
  // The shell: one bent piece that wraps from arm to arm.
  const shell = warp(roundedBox([l + 0.6, h - 9, 6], { r: 2.8, seg: 2, cell: 4 }), ([x, y, z]) => {
    const bend = (Math.abs(x) / (l / 2)) ** 2.6;
    const drop = (y + (h - 9) / 2) / (h - 9);
    return [x * (1 - 0.02 * bend), y - bend * drop * (h - 25), z + bend * (w - 9.6) * (1 - 0.12 * drop) - drop * 1.6 * (1 - bend)];
  });
  m.add(TEAL, { ...shell, height: h - 9 }, [0, 8.6, -w / 2 + 3.6]);
  m.pad(shade(TEAL, 1.12), [l - 11.4, 6, w - 11], [0, 13.2, 2.4], { r: 2.2, puff: 1.2 });
  m.pad(shade(TEAL, 1.12), [l - 13, 15.6, 5.4], [0, 19, -w / 2 + 9.2], { r: 2.2, puff: 1.6, turn: [-8, 0, 0] });
  m.pad(MUSTARD, [13, 8, 4], [0, 19.2, -w / 2 + 14.2], { r: 1.6, puff: 1.6, turn: [-14, 0, 3] });
};

const recliner: Draw = (m, { l, w }) => {
  m.cylinder(PLASTIC, [13.5, 2.6], [0, 0, -0.6], { sides: 24, round: 0.6 });
  m.box(shade(COGNAC, 0.8), [l - 11, 8, w - 9], [0, 2.4, -1], { r: 1.4 });
  for (const x of [-1, 1]) {
    m.box(COGNAC, [6.6, 17, w - 5], [x * (l / 2 - 3.6), 3, 0.4], { r: 2.4, seg: 2 });
    m.pad(shade(COGNAC, 1.1), [7.2, 5, w - 5.6], [x * (l / 2 - 3.6), 18.4, 0.6], { r: 2, puff: 1.2 });
  }
  m.pad(COGNAC, [l - 14.6, 7, w - 13], [0, 13, 2.4], { r: 2.2, puff: 1.2 });
  // The footrest, folded away under the seat.
  m.pad(COGNAC, [l - 14.8, 10.4, 4.6], [0, 3.2, w / 2 - 2.4], { r: 1.8, puff: 1 });
  m.within([0, 17.4, -w / 2 + 7.6], [-10, 0, 0], () => {
    m.box(shade(COGNAC, 0.86), [l - 11, 24, 4], [0, 0, -2.2], { r: 1.8, seg: 2 });
    [[-0.6, 9, l - 12.4], [7.6, 8.8, l - 12], [15.6, 9, l - 13.4]].forEach(([y, tall, wide]) => {
      m.pad(shade(COGNAC, 1.06), [wide, tall, 5.8], [0, y, 0.8], { r: 1.7, puff: 1.1 });
    });
  });
  m.rod(CHROME, [[l / 2 - 0.6, 10, 5], [l / 2 - 0.5, 15.4, 9.4]], 0.55, { sides: 8 });
  m.ball(PLASTIC, [0.5, 1.2, 1.2], [l / 2 - 0.5, 14.6, 9.6], { sides: 10 });
};

const ottoman: Draw = (m, { l, h, w }) => {
  legs(m, WALNUT, { l: l - 2, w: w - 2, h: 5.4, lean: 1.2 });
  m.box(shade(BLUSH, 0.92), [l - 0.8, h - 8.4, w - 0.8], [0, 5, 0], { r: 1.6, seg: 2 });
  m.quilt(BLUSH, [l - 1.4, w - 1.4], [0, h - 3.6, 0], { cell: 7.4, puff: 3 });
  m.box(BLUSH, [l - 0.2, 1.6, w - 0.2], [0, h - 4.2, 0], { r: 0.8, seg: 2 });
};

const diningChair: Draw = (m, { l, h, w }) => {
  for (const x of [-1, 1]) {
    m.rod(WALNUT, [[x * (l / 2 - 0.9), 0, w / 2 - 1], [x * (l / 2 - 1.8), 17, w / 2 - 2.6]], 0.55, { end: 0.95, sides: 9 });
    m.tube(WALNUT, [[x * (l / 2 - 1.2), 0, -w / 2 + 0.7], [x * (l / 2 - 2), 17, -w / 2 + 3], [x * (l / 2 - 1.6), h - 2, -w / 2 + 0.9]], 0.62,
      { smooth: 8, end: 0.62, sides: 9 });
    m.rod(WALNUT, [[x * (l / 2 - 1.6), 14.8, w / 2 - 2.6], [x * (l / 2 - 1.8), 14.8, -w / 2 + 2.6]], 0.6, { sides: 8 });
  }
  m.box(WALNUT, [l - 3, 1.7, 1], [0, 14.2, w / 2 - 2.6], { r: 0.4 });
  m.box(WALNUT, [l - 4, 1.7, 1], [0, 14.2, -w / 2 + 2.8], { r: 0.4 });
  m.pad(SAGE, [l - 0.8, 2.8, w - 2.6], [0, 15.8, 0.7], { r: 1.1, puff: 0.7 });
  const rest = warp(roundedBox([l, 7.6, 1.1], { r: 0.5, seg: 2, cell: 3 }), ([x, y, z]) => [x, y + (x / l) ** 2 * -2.4, z - 2.4 * (1 - (x / (l / 2)) ** 2)]);
  m.add(WALNUT, { ...rest, height: 7.6 }, [0, h - 7.6, -w / 2 + 3]);
};

const barStool: Draw = (m, { l, h, w }) => {
  const r = Math.min(l, w) / 2;
  m.cylinder(OAK, [r - 0.5, 1.7], [0, h - 1.7, 0], { sides: 28, round: 0.6 });
  m.cylinder(IRON, [r - 3, 0.6], [0, h - 2.3, 0], { sides: 20 });
  for (let i = 0; i < 4; i += 1) {
    const turn = (i / 4 + 0.125) * Math.PI * 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    m.rod(IRON, [[c * (r + 1.6), 0, s * (r + 1.6)], [c * (r - 3.6), h - 2, s * (r - 3.6)]], 0.5, { sides: 8 });
  }
  const ring = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
  m.tube(BRASS, ring.map((turn) => [Math.cos(turn) * (r - 0.5), 9.6, Math.sin(turn) * (r - 0.5)]), 0.45, { closed: true, sides: 7 });
};

const officeChair: Draw = (m, { l, h, w }) => {
  const reach = Math.min(l, w) / 2;
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    m.rod(STEEL, [[c * 1.5, 4.8, s * 1.5], [c * (reach - 1.7), 3.2, s * (reach - 1.7)]], 1.1, { end: 0.7, sides: 8 });
    m.cylinder(PLASTIC, [1.35, 1.9], [c * (reach - 1.4), 0, s * (reach - 1.4)], { axis: i % 2 ? 'x' : 'z', sides: 12, round: 0.3 });
  }
  m.cylinder(PLASTIC, [1.7, 5], [0, 3.4, 0], { sides: 14 });
  m.cylinder(CHROME, [1, 7], [0, 8, 0], { sides: 12 });
  m.box(PLASTIC, [9, 1.8, 10], [0, 14.6, 0], { r: 0.6 });
  m.pad(CHARCOAL, [20, 3.8, 19], [0, 16.2, 1.2], { r: 1.7, puff: 0.9 });
  const back = warp(roundedBox([19, 21, 2], { r: 0.95, seg: 2, cell: 3.5 }), ([x, y, z]) => [
    x * (1 - 0.1 * ((y + 3) / 12) ** 2), y, z + (x / 9.5) ** 2 * 2.2 - 1.6 * Math.cos((y / 21) * Math.PI),
  ]);
  m.add(CHARCOAL, { ...back, height: 21 }, [0, h - 25.4, -9.4], [-7, 0, 0]);
  m.box(PLASTIC, [2.2, 6, 1], [0, h - 8.6, -11.7], { r: 0.4, turn: [-9, 0, 0] });
  m.pad(shade(CHARCOAL, 1.1), [13, 5.6, 2.8], [0, h - 5.6, -11.2], { r: 1.2, puff: 0.8, turn: [-9, 0, 0] });
  m.box(PLASTIC, [3, 13, 1.4], [0, 15.6, -10.8], { r: 0.6, turn: [-8, 0, 0] });
  for (const x of [-1, 1]) {
    m.rod(PLASTIC, [[x * 9.4, 17, 0], [x * 11.2, 25, 0]], 0.8, { sides: 8 });
    m.box(PLASTIC, [3, 1.2, 10], [x * 11.4, 24.8, 0.6], { r: 0.55, seg: 2 });
  }
};

export const SEATS: Record<string, Draw> = {
  sofa, loveseat, sectional_long: sectionalLong, sectional_chaise: sectionalChaise, armchair, recliner, ottoman,
  dining_chair: diningChair, bar_stool: barStool, office_chair: officeChair,
};
