// Appliances: brushed steel in the kitchen, white enamel in the laundry, and one small fridge in mint.

import { printed } from '../labelSheet.ts';
import {
  CHROME, ENAMEL, GLASS_DARK, GREY_PLASTIC, IRON, LACQUER, MINT, PLASTIC, print, RUBBER, SCREEN, shade, STEEL, ORANGE_PAINT, BLUE_PAINT,
} from '../palette.ts';
import type { Model } from './kit.ts';
import type { Triple } from './solids.ts';
import { rounded } from './storage.ts';
import type { Draw } from './types.ts';

const DARK_STEEL = shade(STEEL, 0.55);

// A bar handle on two posts.
function handle(m: Model, [from, to]: [Triple, Triple], out = 1.5, r = 0.5): void {
  const lift = ([x, y, z]: Triple): Triple => [x, y, z + out];
  m.rod(CHROME, [lift(from), lift(to)], r, { sides: 10 });
  for (const end of [from, to]) {
    const share = end === from ? 0.1 : 0.9;
    const at = from.map((value, axis) => value + (to[axis] - value) * share) as Triple;
    m.rod(CHROME, [at, lift(at)], r * 0.8, { sides: 8 });
  }
}

const fridge: Draw = (m, { l, h, w }) => {
  m.box(DARK_STEEL, [l - 0.4, h - 2, w - 3.6], [0, 1.6, -1.8], { r: 0.6 });
  m.box(PLASTIC, [l - 3, 2, w - 6], [0, 0, -1]);
  const [door, freezer, z] = [(l - 0.3) / 2, h * 0.3, w / 2 - 2.6];
  m.box(STEEL, [l - 0.1, freezer - 0.4, 2.6], [0, 2.4, z], { r: 0.8, seg: 2 });
  for (const x of [-1, 1]) {
    m.box(STEEL, [door - 0.2, h - freezer - 3, 2.6], [x * (door / 2 + 0.05), freezer + 2.4, z], { r: 0.8, seg: 2 });
    handle(m, [[x * 2, freezer + 8, z + 1.2], [x * 2, h - 10, z + 1.2]], 1.3, 0.55);
    m.box(PLASTIC, [3, 0.8, 3], [x * (l / 2 - 3), h - 0.9, z - 1.4], { r: 0.3 });
  }
  handle(m, [[-l * 0.36, freezer - 3.6, z + 1.2], [l * 0.36, freezer - 3.6, z + 1.2]], 1.3, 0.55);
  // The water and ice panel, and what the children drew.
  m.box(LACQUER, [7, 12, 0.5], [-l * 0.27, h * 0.56, z + 1.2], { r: 0.4 });
  m.box(shade(GREY_PLASTIC, 0.6), [5.4, 6.4, 0.6], [-l * 0.27, h * 0.57, z + 1.2], { r: 0.3 });
  m.label(print('#FFFFFF'), printed('drawing'), [l * 0.26, h * 0.68, z + 1.36], { size: [8, 10.2], roll: -4 });
  m.ball(ORANGE_PAINT, [0.7, 0.7, 0.4], [l * 0.26, h * 0.68 + 4.2, z + 1.4], { sides: 10 });
  m.ball(BLUE_PAINT, [0.6, 0.6, 0.4], [l * 0.36, h * 0.52, z + 1.4], { sides: 10 });
};

const miniFridge: Draw = (m, { l, h, w }) => {
  m.box(MINT, [l, h - 1.6, w - 3], [0, 1.6, -1.4], { r: 2.4, seg: 3 });
  m.box(shade(MINT, 1.04), [l - 0.2, h - 1.8, 2.8], [0, 1.7, w / 2 - 2.6], { r: 1.35, seg: 2 });
  m.box(shade(MINT, 0.6), [l - 0.7, h - 2.4, 0.5], [0, 2, w / 2 - 4], { r: 0.2 });
  handle(m, [[-l / 2 + 2.6, h * 0.5, w / 2 - 1.4], [-l / 2 + 2.6, h * 0.8, w / 2 - 1.4]], 1.1, 0.5);
  m.box(CHROME, [5.4, 1, 0.4], [l * 0.18, h * 0.84, w / 2 - 1.2], { r: 0.2 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.cylinder(PLASTIC, [1, 2], [x * (l / 2 - 3), 0, z * (w / 2 - 4) - 0.6], { sides: 10 });
    }
  }
};

const stove: Draw = (m, { l, h, w }) => {
  const top = h * 0.76;
  m.box(STEEL, [l, top - 2.4, w - 2.4], [0, 2, -1.2], { r: 0.5 });
  m.box(PLASTIC, [l - 2, 2.2, w - 4], [0, 0, -1]);
  // The oven door with its window, and the drawer under it.
  m.box(STEEL, [l - 0.6, top * 0.55, 1.6], [0, top * 0.26, w / 2 - 1.7], { r: 0.5 });
  m.box(GLASS_DARK, [l - 7.4, top * 0.3, 0.5], [0, top * 0.33, w / 2 - 0.95], { r: 0.8, seg: 2 });
  m.box(STEEL, [l - 0.6, top * 0.18, 1.6], [0, 2.4, w / 2 - 1.7], { r: 0.5 });
  handle(m, [[-l * 0.38, top * 0.75, w / 2 - 1.2], [l * 0.38, top * 0.75, w / 2 - 1.2]], 0.9, 0.5);
  m.box(shade(STEEL, 0.94), [l, 4, 2.2], [0, top - 4.6, w / 2 - 1.8], { r: 0.6 });
  for (let i = 0; i < 5; i += 1) {
    m.cylinder(LACQUER, [1.15, 1.5], [(i - 2) * l * 0.18, top - 3.8, w / 2 - 0.65], { axis: 'z', sides: 14, round: 0.2 });
  }
  m.box(LACQUER, [l - 0.4, 1, w - 2.6], [0, top - 1, -0.8], { r: 0.4 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const [cx, cz] = [x * l * 0.24, z * w * 0.2 + 0.6];
      m.cylinder(IRON, [2.2, 0.7], [cx, top - 0.1, cz], { sides: 16, round: 0.2 });
      for (const turn of [0, 1]) {
        m.box(RUBBER, turn ? [0.6, 0.8, 9] : [9, 0.8, 0.6], [cx, top + 0.7, cz]);
      }
      m.tube(RUBBER, rounded(9.2, 9.2, 1.4, 2).map(([a, b]): Triple => [cx + a, top + 0.7, cz + b]), 0.4, { closed: true, sides: 6 });
    }
  }
  m.box(STEEL, [l, h - top + 1, 2.6], [0, top - 1, -w / 2 + 1.3], { r: 0.8, seg: 2 });
  m.label(print('#FFFFFF', 0.2), printed('clock'), [0, h - 4.6, -w / 2 + 2.68], { size: [7.2, 3.6] });
};

const dishwasher: Draw = (m, { l, h, w }) => {
  m.box(GREY_PLASTIC, [l - 0.2, h - 4, w - 2.6], [0, 4, -1.3], { r: 0.4 });
  m.box(PLASTIC, [l - 1, 4.2, w - 5], [0, 0, -1]);
  m.box(STEEL, [l, h - 8.8, 2], [0, 4, w / 2 - 1.7], { r: 0.6, seg: 2 });
  m.box(LACQUER, [l, 4.2, 2], [0, h - 4.4, w / 2 - 1.7], { r: 0.6, seg: 2 });
  handle(m, [[-l * 0.36, h - 8.4, w / 2 - 0.8], [l * 0.36, h - 8.4, w / 2 - 0.8]], 0.7, 0.5);
  m.label(print('#FFFFFF', 0.2), printed('clock'), [l * 0.26, h - 2.3, w / 2 - 0.66], { size: [4.6, 2.2] });
  for (let i = 0; i < 4; i += 1) {
    m.cylinder(GREY_PLASTIC, [0.42, 0.3], [-l * 0.36 + i * 1.9, h - 2.7, w / 2 - 0.6], { axis: 'z', sides: 10 });
  }
};

// The round door of a washer: a chrome ring, a rubber lip and a dark glass bowl.
function porthole(m: Model, [x, y, z]: Triple, r: number, bowl = GLASS_DARK): void {
  m.within([x, y, z], [90, 0, 0], () => {
    m.turned(CHROME, [[r * 0.74, 0], [r, 0], [r, 0.9], [r * 0.93, 1.5], [r * 0.8, 1.5], [r * 0.74, 0.8]], [0, 0, 0], { sides: 40 });
    m.turned(RUBBER, [[r * 0.66, 0.5], [r * 0.78, 0.5], [r * 0.78, 1.1], [r * 0.7, 1.1]], [0, 0, 0], { sides: 32 });
    m.turned(bowl, [[r * 0.72, 0.6], [r * 0.6, 1.2], [r * 0.42, 1.6], [r * 0.2, 1.8], [0, 1.85]], [0, 0, 0], { sides: 32 });
  });
}

const laundry = (dryer: boolean): Draw => (m, { l, h, w }) => {
  const face = w / 2 - 2;
  m.box(ENAMEL, [l, h - 1.4, w - 2], [0, 1.4, -1], { r: 1.2, seg: 2 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.cylinder(PLASTIC, [1.2, 1.8], [x * (l / 2 - 3), 0, z * (w / 2 - 4) - 1], { sides: 10 });
    }
  }
  m.box(shade(ENAMEL, 0.8), [l - 1.4, 0.3, 0.4], [0, h - 8, face - 0.1]);
  if (dryer) {
    porthole(m, [0, h * 0.45, face], l * 0.36, shade(GREY_PLASTIC, 1.1));
    m.box(shade(ENAMEL, 0.7), [l * 0.5, 0.35, 0.3], [0, 4.2, face], {});
    m.box(shade(ENAMEL, 0.7), [l * 0.5, 0.35, 0.3], [0, 5.3, face], {});
  } else {
    porthole(m, [0, h * 0.43, face], l * 0.38);
    m.box(shade(ENAMEL, 0.95), [l * 0.3, 4.6, 0.8], [-l * 0.31, h - 6.9, face - 0.2], { r: 0.3 });
    m.box(shade(ENAMEL, 0.7), [l * 0.2, 0.7, 0.5], [-l * 0.31, h - 6.2, face + 0.2], { r: 0.2 });
  }
  m.label(print('#FFFFFF', 0.2), printed('washer'), [l * 0.03 + (dryer ? -l * 0.2 : l * 0.02), h - 4.6, face + 0.06], { size: [l * 0.3, 2] });
  m.cylinder(CHROME, [2.1, 1.7], [l * 0.33, h - 6.7, face + 0.7], { axis: 'z', sides: 22, round: 0.4 });
  m.box(PLASTIC, [0.4, 1.5, 0.3], [l * 0.33, h - 4.8, face + 1.6]);
};

const microwave: Draw = (m, { l, h, w }) => {
  m.box(STEEL, [l, h - 0.8, w - 1.6], [0, 0.8, -0.8], { r: 0.7 });
  m.box(LACQUER, [l * 0.7, h - 2, 1.4], [-l * 0.14, 1.4, w / 2 - 1.2], { r: 0.5 });
  m.box(SCREEN, [l * 0.5, h - 5.4, 0.4], [-l * 0.17, 3.1, w / 2 - 0.5], { r: 0.4 });
  handle(m, [[l * 0.17, 2.8, w / 2 - 0.7], [l * 0.17, h - 2.2, w / 2 - 0.7]], 0.7, 0.35);
  m.box(PLASTIC, [l * 0.25, h - 2, 1.2], [l * 0.36, 1.4, w / 2 - 1.2], { r: 0.4 });
  m.label(print('#FFFFFF', 0.2), printed('clock'), [l * 0.36, h - 3, w / 2 - 0.56], { size: [4.2, 2.1] });
  for (let i = 0; i < 9; i += 1) {
    m.box(GREY_PLASTIC, [1, 0.8, 0.3], [l * 0.36 + ((i % 3) - 1) * 1.4, 2.4 + Math.floor(i / 3) * 1.5, w / 2 - 0.55], { r: 0.1 });
  }
  for (const x of [-1, 1]) {
    m.box(PLASTIC, [1.6, 1, w - 6], [x * (l / 2 - 2.4), 0, -1]);
  }
};

export const APPLIANCES: Record<string, Draw> = {
  fridge, mini_fridge: miniFridge, stove, dishwasher, washer: laundry(false), dryer: laundry(true), microwave,
};
