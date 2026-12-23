// Cartons as movers sell them, taped and written on, and what travels in one: screens, a lamp, a mirror, a rug. Also the
// crate for anything the catalog does not know.

import type { Size } from '../../engine/contract.ts';
import type { Print } from '../labelSheet.ts';
import { printed, scribbled, scribbleFor } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import {
  CREAM, DARK_WOOD, IRON, KRAFT, NAVY, OAT, ORANGE_PAINT, paintOf, PINE, PLASTIC, print, RUST, shade, TAPE, YELLOW_PAINT,
} from '../palette.ts';
import type { Facing, Model, Region } from './kit.ts';
import { roundedBox, warp } from './solids.ts';
import type { Pair } from './solids.ts';
import type { Draw, Look } from './types.ts';

const LIFT = 0.07;
const FRAGILE = print('#FFFFFF', 0.4);

// Tape along the top seam and a hand's width down both ends.
function tapeTop(m: Model, { l, h, w }: Size, drop = 4.2): void {
  m.box(shade(KRAFT, 0.62), [l - 1, 0.05, 0.3], [0, h - 0.04, 0]);
  m.box(TAPE, [l, 0.08, 2.5], [0, h - 0.03, 0]);
  for (const x of [-1, 1]) {
    m.box(TAPE, [0.08, drop, 2.5], [x * (l / 2 - 0.01), h - drop, 0]);
    // The flaps of the short ends show under the seam.
    m.box(shade(KRAFT, 0.72), [0.16, 0.05, w - 1.4], [x * (l / 2 - Math.min(w, l) * 0.02), h - 0.05, 0]);
  }
}

// A turn of red tape right around the box.
function wrapFragile(m: Model, { l, h, w }: Size, y = h * 0.7, tall = 2.1): void {
  const slice = (side: number): Region => printed('fragile', [0, 0, Math.min(1, side / (tall * 12.8)), 1]);
  const at = y + tall / 2;
  m.label(FRAGILE, slice(l), [0, at, w / 2 + LIFT], { size: [l + 0.1, tall], facing: 'front' });
  m.label(FRAGILE, slice(l), [0, at, -w / 2 - LIFT], { size: [l + 0.1, tall], facing: 'back' });
  m.label(FRAGILE, slice(w), [l / 2 + LIFT, at, 0], { size: [w + 0.1, tall], facing: 'right' });
  m.label(FRAGILE, slice(w), [-l / 2 - LIFT, at, 0], { size: [w + 0.1, tall], facing: 'left' });
}

// Where a label of this shape fits on a face, `share` of its width.
const sized = (wide: number, shape: number, share: number): Pair => [wide * share, (wide * share) / shape];

function writeOn(m: Model, { l, h, w }: Size, look: Look, card: Finish): void {
  const text = scribbled(scribbleFor(look.kind, look.number));
  const [front, side, top] = [sized(l, 4, 0.86), sized(w, 4, 0.86), sized(Math.min(l, w * 1.4), 4, 0.7)];
  const y = h * (look.fragile ? 0.42 : 0.56);
  const roll = look.pick([-2, 1.5, 0, 3, -1]);
  m.label(card, text, [0, y, w / 2 + LIFT], { size: front, roll });
  m.label(card, text, [-l / 2 - LIFT, y, 0], { size: side, facing: 'left', roll: -roll });
  m.label(card, text, [l / 2 + LIFT, y, 0], { size: side, facing: 'right', roll });
  m.label(card, text, [l * 0.04, h + LIFT, w * 0.29], { size: top, facing: 'up', roll });
}

const carton: Draw = (m, size, look) => {
  const { l, h, w } = size;
  const card = shade(KRAFT, look.pick([1, 0.965, 1.035, 0.985, 1.015]));
  m.box(card, [l - 0.12, h - 0.05, w - 0.12], [0, 0, 0], { r: 0.42, cell: 99 });
  tapeTop(m, size, Math.min(4.2, h * 0.3));
  writeOn(m, size, look, card);
  const mark = printed(look.kind in PRINTED ? (look.kind as Print) : 'care');
  const [front, side] = [sized(l, 340 / 130, 0.42), sized(w, 340 / 130, 0.42)];
  m.label(card, mark, [l * 0.24, h * 0.17, w / 2 + LIFT], { size: front });
  m.label(card, mark, [-l * 0.24, h * 0.17, -w / 2 - LIFT], { size: front, facing: 'back' });
  m.label(card, printed('care'), [-l / 2 - LIFT, h * 0.17, w * 0.22], { size: side, facing: 'left' });
  m.label(card, printed('care'), [l / 2 + LIFT, h * 0.17, -w * 0.22], { size: side, facing: 'right' });
  if (h > 20) {
    // Hand holes.
    for (const x of [-1, 1]) {
      m.box(shade(KRAFT, 0.32), [0.1, 1.3, 3.8], [x * (l / 2 - 0.03), h * 0.74, 0]);
    }
  }
  if (look.kind === 'dish_box') {
    m.box(TAPE, [l + 0.02, 1.8, w + 0.02], [0, h * 0.04, 0], { cell: 99 });
  }
  if (look.fragile) {
    wrapFragile(m, size, h * 0.66, Math.min(2.3, h * 0.13));
  }
};
const PRINTED = { small_box: 1, medium_box: 1, large_box: 1, dish_box: 1, wardrobe_box: 1 };

const tote: Draw = (m, { l, h, w }, look) => {
  const body = look.pick([paintOf('#2B2E35', 0.5), paintOf('#2B2E35', 0.5), paintOf('#2E5E94', 0.5)]);
  const lid = look.pick([YELLOW_PAINT, YELLOW_PAINT, ORANGE_PAINT]);
  const tub = warp(roundedBox([l - 1.6, h - 2, w - 1.6], { r: 1.6, seg: 2, cell: 6 }), ([x, y, z]) => {
    const share = 0.91 + 0.09 * ((y + h / 2) / h);
    return [x * share, y, z * share];
  });
  m.add(body, { ...tub, height: h - 2 }, [0, 0, 0]);
  for (let i = 0; i < 6; i += 1) {
    m.box(shade(body, 1.2), [0.7, h - 6, 0.5], [(i - 2.5) * l * 0.145, 1.6, w / 2 - 1.35], { r: 0.2, turn: [2.5, 0, 0] });
  }
  m.box(shade(body, 1.1), [l - 0.8, 1.5, w - 0.8], [0, h - 3.6, 0], { r: 0.6 });
  m.box(lid, [l, 1.7, w], [0, h - 2.5, 0], { r: 0.8, seg: 2 });
  m.box(shade(lid, 0.96), [l - 4.4, 0.8, w - 4.4], [0, h - 0.8, 0], { r: 0.4 });
  for (const x of [-1, 1]) {
    m.box(body, [1.4, 2.6, 6], [x * (l / 2 - 0.7), h - 5, 0], { r: 0.5 });
  }
  const text = scribbled(scribbleFor(look.kind, look.number));
  const strip = print('#F3E3B8', 0.8);
  m.label(strip, text, [0, h * 0.47, w / 2 - 0.5], { size: [l * 0.52, l * 0.13], roll: look.pick([-2, 1, 2]) });
  m.label(strip, text, [-l / 2 + 0.2, h * 0.47, 0], { size: [w * 0.62, w * 0.155], facing: 'left', roll: 1 });
  m.label(strip, text, [0, h + 0.05, 0], { size: [l * 0.5, l * 0.125], facing: 'up' });
};

const suitcase: Draw = (m, { l, h, w }, look) => {
  const shell = look.pick([paintOf('#D98E7F', 0.4), paintOf('#2B7F83', 0.4), paintOf('#E0A32E', 0.4), paintOf('#5E7FA3', 0.4)]);
  const foot = 1.9;
  m.box(shell, [l, h - foot - 1.4, w - 0.8], [0, foot, 0], { r: 2.8, seg: 3 });
  for (let i = 0; i < 7; i += 1) {
    const x = (i - 3) * l * 0.118;
    m.box(shade(shell, 0.93), [1.1, h - foot - 6.8, w], [x, foot + 2.7, 0], { r: 0.5, seg: 2 });
  }
  m.box(PLASTIC, [l + 0.02, h - foot - 1.5, 0.5], [0, foot + 0.05, 0], { r: 0.24 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.cylinder(PLASTIC, [1.1, 1], [x * (l / 2 - 3), 0, z * (w / 2 - 2.6)], { axis: 'x', sides: 12, round: 0.2 });
      m.box(PLASTIC, [1.7, 1, 1.9], [x * (l / 2 - 3), 1.5, z * (w / 2 - 2.6)], { r: 0.3 });
    }
  }
  m.tube(PLASTIC, [[-4, h - 1.6, 0], [-4, h - 0.5, 0], [4, h - 0.5, 0], [4, h - 1.6, 0]], 0.5, { sides: 8 });
  m.box(PLASTIC, [3.4, 1, 1.8], [0, h - 1.7, 0], { r: 0.3 });
  const at = look.pick([0, 0.25, 0.5]);
  const badge = (x: number, y: number, from: number, r: number) => m.label(print('#FFFFFF', 0.5), printed('stickers', [from + 0.0155, 0.27, from + 0.2445, 0.73]), [x, y, w / 2 + 0.08], {
    size: [r, r], roll: 14 - from * 50, round: true,
  });
  badge(-l * 0.2, h * 0.66, at, 5);
  badge(l * 0.2, h * 0.36, (at + 0.25) % 1, 4.2);
};

// A flat carton with a picture of what is in it.
const screenBox: Draw = (m, size) => {
  const { l, h, w } = size;
  m.box(KRAFT, [l - 0.12, h - 0.05, w - 0.12], [0, 0, 0], { r: 0.4, cell: 99 });
  tapeTop(m, size, 3.4);
  const art = sized(l, 768 / 400, Math.min(0.86, (h * 0.8 * (768 / 400)) / l));
  m.label(print('#E9CFA3', 0.7), printed('tv'), [0, h * 0.45, w / 2 + LIFT], { size: art });
  m.label(print('#E9CFA3', 0.7), printed('tv'), [0, h * 0.45, -w / 2 - LIFT], { size: art, facing: 'back' });
  for (const [facing, x] of [['left', -1], ['right', 1]] as [Facing, number][]) {
    m.label(KRAFT, printed('care', [0.68, 0, 1, 1]), [x * (l / 2 + LIFT), h * 0.3, 0], { size: [w * 0.6, w * 0.72], facing });
  }
  wrapFragile(m, size, h * 0.86, Math.min(2.6, h * 0.07));
};

const lampBox: Draw = (m, size) => {
  const { l, h, w } = size;
  m.box(KRAFT, [l - 0.12, h - 0.05, w - 0.12], [0, 0, 0], { r: 0.4, cell: 99 });
  tapeTop(m, size, 5);
  const art: Pair = [l * 0.78, l * 1.56];
  m.label(KRAFT, printed('lamp'), [0, h * 0.42, w / 2 + LIFT], { size: art });
  m.label(KRAFT, printed('lamp'), [-l / 2 - LIFT, h * 0.42, 0], { size: art, facing: 'left' });
  m.label(KRAFT, printed('lamp'), [l / 2 + LIFT, h * 0.42, 0], { size: art, facing: 'right' });
  wrapFragile(m, size, h * 0.68, 2);
};

// A mirror behind the slats of its crate.
const mirror: Draw = (m, { l, h, w }) => {
  m.box(shade(PINE, 0.86), [l - 1, h - 1, 0.6], [0, 0.5, -w / 2 + 0.6]);
  m.box(DARK_WOOD, [l - 5, h - 5, 1.4], [0, 2.5, -0.4], { r: 0.5 });
  m.box({ color: '#CFE2EE', rough: 0.06, metal: 0.55, grain: 0 }, [l - 8, h - 8, 0.4], [0, 4, 0.4]);
  for (const y of [0, h - 3]) {
    m.box(PINE, [l, 3, 1.2], [0, y, w / 2 - 0.6], { r: 0.2 });
    m.box(PINE, [l, 3, 1.2], [0, y, -w / 2 + 0.6], { r: 0.2 });
  }
  for (const x of [-1, 1]) {
    m.box(shade(PINE, 0.95), [3, h - 0.4, w - 2], [x * (l / 2 - 1.5), 0.2, 0], { r: 0.2 });
  }
  const slope = (Math.atan2(h - 5, l - 5) * 180) / Math.PI;
  m.box(shade(PINE, 1.05), [Math.hypot(l - 6, h - 6), 2.4, 0.7], [0, h / 2 - 1.2, w / 2 - 0.6], { r: 0.15, turn: [0, 0, slope] });
  m.label(FRAGILE, printed('fragile', [0, 0, 0.66, 1]), [0, h - 1.5, w / 2 + 0.06], { size: [22, 2.5] });
};

// A rolled rug, tied in three places, its pattern showing on the outside and its layers at the ends.
const rug: Draw = (m, { l, h }) => {
  const r = h / 2;
  const field = shade(RUST, 0.78);
  const bands: [number, number, Finish][] = [
    [0, 0.03, CREAM], [0.03, 0.09, field], [0.09, 0.11, CREAM], [0.11, 0.17, NAVY], [0.17, 0.19, CREAM], [0.19, 0.81, field],
    [0.81, 0.83, CREAM], [0.83, 0.89, NAVY], [0.89, 0.91, CREAM], [0.91, 0.97, field], [0.97, 1, CREAM],
  ];
  for (const [from, to, cloth] of bands) {
    m.turned(cloth, [[r - 0.35, 0], [r - 0.35, (to - from) * l]], [-l / 2 + from * l, r, 0], { axis: 'x', sides: 22 });
  }
  // Diamonds along the middle.
  for (let i = 0; i < 6; i += 1) {
    const x = (i - 2.5) * l * 0.095;
    for (const [turn, cloth] of [[0, NAVY], [70, OAT], [-70, OAT]] as [number, Finish][]) {
      // Laid flat first, then wrapped around the roll.
      const diamond = warp(roundedBox([4.4, 4.4, 0.1], { cell: 1.2 }), ([a, b, c]) => {
        const [along, up] = [(a - b) * 0.707, (a + b) * 0.707];
        return [along, Math.sin(up / r) * (r + c - 0.3), Math.cos(up / r) * (r + c - 0.3)];
      });
      m.within([x + (turn ? l * 0.047 : 0), r, 0], [turn, 0, 0], () => m.add(cloth, { ...diamond, height: 0 }));
    }
  }
  for (const x of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const out = r - 0.5 - i * 1.15;
      m.turned(i % 2 ? shade(OAT, 0.72) : shade(CREAM, 0.95), [[out, 0], [out - 1.15, 0]], [x * (l / 2 - 0.05), r, 0], { sides: 20, turn: [0, 0, x * -90] });
    }
  }
  for (const x of [-0.36, 0, 0.36]) {
    m.turned(shade(OAT, 0.8), [[r - 0.5, 0], [r, 0.12], [r, 0.7], [r - 0.5, 0.8]], [x * l, r, 0], { axis: 'x', sides: 22 });
  }
};

// The crate for what the catalog does not know, with the visitor's own words stencilled on it.
const crate: Draw = (m, size) => {
  const { l, h, w } = size;
  const board = Math.min(1.2, Math.min(l, h, w) * 0.09);
  m.box(shade(DARK_WOOD, 0.7), [l - board * 2, h - board * 2, w - board * 2], [0, board, 0]);
  const rows = Math.max(2, Math.round(h / 6.5));
  const tall = h / rows;
  for (let row = 0; row < rows; row += 1) {
    const tone = shade(PINE, 0.93 + ((row * 5) % 4) * 0.045);
    m.box(tone, [l - board, tall - 0.35, w - board], [0, row * tall + 0.17, 0], { r: 0.15 });
  }
  const post = Math.min(3.2, Math.min(l, w) * 0.16);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.box(shade(PINE, 0.86), [post, h, board], [x * (l / 2 - post / 2), 0, z * (w / 2 - board / 2)], { r: 0.15 });
      m.box(shade(PINE, 0.86), [board, h, post], [x * (l / 2 - board / 2), 0, z * (w / 2 - post / 2)], { r: 0.15 });
      for (const y of [0.12, 0.5, 0.88]) {
        m.ball(IRON, [0.22, 0.22, 0.14], [x * (l / 2 - post / 2), h * y, z * (w / 2 - 0.05)], { sides: 6 });
      }
    }
  }
  const top = Math.max(2, Math.round(w / 6.5));
  for (let i = 0; i < top; i += 1) {
    m.box(shade(PINE, 0.95 + ((i * 3) % 4) * 0.04), [l - 0.2, board, w / top - 0.35], [0, h - board, ((i + 0.5) / top - 0.5) * w], { r: 0.15 });
  }
  const words = (wide: number, high: number): Pair => {
    const width = Math.min(wide - post * 2 - 1, (high - 2) * 2);
    return [width, width / 2];
  };
  const face = w / 2 - board / 2 + 0.08;
  m.stencil(PINE, [0, h * 0.5, face], { size: words(l, h) });
  m.stencil(PINE, [-l / 2 + board / 2 - 0.08, h * 0.5, 0], { size: words(w, h), facing: 'left' });
  m.stencil(PINE, [l / 2 - board / 2 + 0.08, h * 0.5, 0], { size: words(w, h), facing: 'right' });
  m.label(FRAGILE, printed('fragile', [0, 0, 0.33, 1]), [-l / 2 + post + 4.6, h - 2.2, face + 0.06], { size: [8, 1.9], roll: 4 });
};

export const BOXES: Record<string, Draw> = {
  small_box: carton, medium_box: carton, large_box: carton, dish_box: carton, wardrobe_box: carton, tote, suitcase,
  tv: screenBox, small_tv: screenBox, floor_lamp: lampBox, mirror, rug, custom: crate,
};
