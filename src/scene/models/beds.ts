// Beds as a crew carries them: the mattress and its springs, and the frame, the headboard and the crib taken apart.

import type { Size } from '../../engine/contract.ts';
import type { Finish } from '../palette.ts';
import { BIRCH, BRASS, CREAM, DUSK, ENAMEL, NAVY, OAT, ORANGE_PAINT, SAGE, shade, TICKING, WALNUT } from '../palette.ts';
import type { Model } from './kit.ts';
import type { Pair, Triple } from './solids.ts';
import type { Draw } from './types.ts';

// The line around a flat block with round corners, as a cord sewn on its edge.
function around(l: number, w: number, r: number, y: number): Triple[] {
  const corners: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  return corners.flatMap(([x, z, quarter]) => Array.from({ length: 5 }, (_, i): Triple => {
    const turn = (quarter + i / 4) * (Math.PI / 2);
    return [x * (l / 2 - r) + Math.cos(turn) * r, y, z * (w / 2 - r) + Math.sin(turn) * r];
  }));
}

function mattress(m: Model, { l, h, w }: Size): void {
  const rise = 1.1;
  m.box(shade(CREAM, 0.97), [l - 0.5, h - rise * 2, w - 0.5], [0, rise, 0], { r: 2.2, seg: 2 });
  // The band around its side, in the maker's blue.
  m.box(DUSK, [l - 0.1, 1.3, w - 0.1], [0, h / 2 - 0.65, 0], { r: 0.6 });
  const cell = 9.5;
  m.quilt(CREAM, [l - 3, w - 3], [0, h - rise - 0.45, 0], { cell, puff: rise + 0.4 });
  m.within([0, rise + 0.45, 0], [180, 0, 0], () => m.quilt(CREAM, [l - 3, w - 3], [0, 0, 0], { cell, puff: rise + 0.4 }));
  for (const y of [rise + 0.4, h - rise - 0.4]) {
    m.tube(shade(DUSK, 0.95), around(l - 0.7, w - 0.7, 2.4, y), 0.42, { closed: true, sides: 6 });
  }
  for (const x of [-1, 1]) {
    m.box(shade(DUSK, 0.8), [7, 1, 0.5], [x * l * 0.22, h / 2 - 0.5, w / 2 - 0.1], { r: 0.2 });
  }
}

// Springs in striped ticking, with guards on the corners.
function boxSpring(m: Model, { l, h, w }: Size): void {
  m.box(TICKING, [l - 0.4, h - 0.2, w - 0.4], [0, 0.1, 0], { r: 1.1, seg: 2 });
  const count = Math.round(w / 5.4);
  for (let i = 0; i < count; i += 1) {
    const z = ((i + 0.5) / count - 0.5) * (w - 3);
    for (const [shift, wide] of [[-0.7, 0.9], [0.65, 0.32]]) {
      m.box(NAVY, [l - 2.6, 0.14, wide], [0, h - 0.14, z + shift]);
      m.box(NAVY, [l - 2.6, 0.14, wide], [0, 0, z + shift]);
    }
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.box(ENAMEL, [3.4, h - 1.4, 3.4], [x * (l / 2 - 1.7), 0.7, z * (w / 2 - 1.7)], { r: 1.2, seg: 2 });
    }
  }
}

// Side rails, slats and the centre beam, stacked and strapped.
const bedFrame: Draw = (m, { l, h, w }) => {
  m.box(WALNUT, [l, 6.4, 1.5], [0, 0, w / 2 - 0.9], { r: 0.35 });
  m.box(WALNUT, [l - 1.4, 6.4, 1.5], [0.4, 0, w / 2 - 2.8], { r: 0.35 });
  for (const x of [-1, 1]) {
    m.box(BRASS, [0.7, 4, 3.6], [x * (l / 2 - 1), 1.2, w / 2 - 2]);
  }
  const length = l * 0.76;
  for (let layer = 0; layer < 7; layer += 1) {
    for (const [i, z] of [-w / 2 + 2.1, -w / 2 + 6].entries()) {
      m.box(shade(BIRCH, 0.94 + ((layer * 3 + i * 5) % 4) * 0.04), [length, 0.95, 3.6],
        [((layer * 7 + i * 3) % 5) - 2 + (i ? 3 : -3), layer * 1.02, z], { r: 0.2 });
    }
  }
  m.box(WALNUT, [l * 0.9, 2.6, 3.2], [-1, 7.2, -w / 2 + 2.6], { r: 0.4 });
  for (let i = 0; i < 4; i += 1) {
    m.rod(WALNUT, [[-l * 0.16 + i * 0.6, 8.6 + (i % 2) * 1.9, -1.4 + i * 1.7], [l * 0.12 + i * 0.6, 8.6 + (i % 2) * 1.9, -1.4 + i * 1.7]], 0.75, { end: 1.05, sides: 9 });
  }
  for (const x of [-0.27, 0.27]) {
    m.box(ORANGE_PAINT, [1.7, h - 0.2, w - 0.1], [l * x, 0.2, 0], { r: 0.5 });
  }
};

// A padded headboard in upright channels, on a walnut frame.
const headboard: Draw = (m, { l, h, w }) => {
  m.box(WALNUT, [l, h - 12, 1.8], [0, 12, -w / 2 + 0.9], { r: 0.8, seg: 2 });
  const count = 9;
  const each = (l - 3) / count;
  for (let i = 0; i < count; i += 1) {
    m.pad(SAGE, [each - 0.1, h - 15.4, w - 1.4], [-l / 2 + 1.5 + each * (i + 0.5), 13.6, 0.7], { r: 1.5, puff: 1.1 });
  }
  for (const x of [-1, 1]) {
    m.box(WALNUT, [3.4, 14, 1.8], [x * (l / 2 - 7), 0, -w / 2 + 0.9], { r: 0.4 });
  }
};

function railing(m: Model, finish: Finish, [l, h]: Pair, z: number): void {
  m.box(finish, [l, 2.2, 1.5], [0, h - 2.2, z], { r: 0.6, seg: 2 });
  m.box(finish, [l, 2, 1.5], [0, 1.4, z], { r: 0.4 });
  for (const x of [-1, 1]) {
    m.box(finish, [2, h, 1.6], [x * (l / 2 - 1), 0, z], { r: 0.6, seg: 2 });
  }
  const bars = Math.round(l / 4);
  for (let i = 1; i < bars; i += 1) {
    const x = -l / 2 + (l * i) / bars;
    m.rod(finish, [[x, 3, z], [x, h - 2, z]], 0.48, { sides: 7 });
  }
}

const crib: Draw = (m, { l, h, w }) => {
  railing(m, BIRCH, [l, h], w / 2 - 0.9);
  railing(m, shade(BIRCH, 0.95), [l, h - 1], w / 2 - 2.9);
  for (const [i, z] of [w / 2 - 4.9, w / 2 - 6.4].entries()) {
    m.box(ENAMEL, [l * 0.56, h - 3 + i, 1.1], [-l * 0.18 + i * 2, 0, z], { r: 0.5, seg: 2 });
  }
  m.box(OAT, [l - 3, h - 6, 1.6], [0, 0.4, -w / 2 + 0.9], { r: 0.7, seg: 2 });
  for (const x of [-0.24, 0.24]) {
    m.box(ORANGE_PAINT, [1.5, h - 0.4, w], [l * x, 0.2, 0], { r: 0.4 });
  }
};

export const BEDS: Record<string, Draw> = {
  king_mattress: mattress, queen_mattress: mattress, full_mattress: mattress, twin_mattress: mattress,
  box_spring: boxSpring, half_box_spring: boxSpring, bed_frame: bedFrame, headboard, crib,
};
