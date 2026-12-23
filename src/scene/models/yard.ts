// The basement, the garage and the yard: the hot tub, the safe, the gym, the mower, the grill, a golf bag, and the two
// things nobody packs until the last minute, the aquarium and the plant.

import { hash, printed } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import {
  ALUMINIUM, BRASS, CHARCOAL, CHROME, CREAM, ENAMEL, GREY_PLASTIC, IRON, LACQUER, LEAF, MUSTARD, ORANGE_PAINT, paintOf, PLASTIC,
  print, RED_PAINT, RUBBER, SAFE_GREEN, SCREEN, shade, SOIL, STEEL, TEAK, TEAL, TERRACOTTA, WHITE_PAINT,
} from '../palette.ts';
import type { Model } from './kit.ts';
import { bend, plate, roundedBox, warp } from './solids.ts';
import type { Pair, Triple } from './solids.ts';
import { rounded } from './storage.ts';
import type { Draw } from './types.ts';

const FRAGILE = print('#FFFFFF', 0.4);

// Stood on its side: the shell faces out, its folded cover strapped over the lower half.
const hotTub: Draw = (m, { l, h, w }) => {
  const shell = paintOf('#EAF1F0', 0.18);
  const water = paintOf('#BFE0E2', 0.14);
  const cover: Finish = { color: '#6B4534', rough: 0.55, metal: 0, grain: 0 };
  // The skirt: narrow boards all the way round.
  const boards = 15;
  for (let i = 0; i < boards; i += 1) {
    const at = ((i + 0.5) / boards - 0.5) * (l - 9);
    const wide = (l - 9) / boards - 0.45;
    const tone = shade(TEAK, 0.9 + ((i * 5) % 4) * 0.05);
    for (const side of [-1, 1]) {
      m.box(tone, [wide, 1.1, w - 7], [at, side > 0 ? h - 1.9 : 0.8, -2.8]);
      m.box(tone, [1.1, wide, w - 7], [side * (l / 2 - 1.3), h / 2 + at - wide / 2, -2.8]);
    }
  }
  m.box(PLASTIC, [l - 6, h - 6, 1.4], [0, 3, -w / 2 + 0.8], { r: 0.6 });
  // The shell: a broad rim, and inside it steps down to the seats, the floor and the jets.
  const ring = (side: number, r: number): Pair[] => rounded(side, side, r, 7).map(([x, y]): Pair => [x, y + h / 2]);
  const lip = w / 2 - 5.4;
  // Only the back is solid: the shell sinks into the rest.
  m.add(shade(TEAK, 0.55), plate(ring(l - 4, 9), w * 0.32), [0, 0, -w * 0.31]);
  m.add(shell, plate(ring(l, 9), 5, { bevel: 2, holes: [ring(l - 17, 11)] }), [0, 0, lip + 2.5]);
  m.add(water, plate(ring(l - 14, 12), 2, { holes: [ring(l - 36, 9)] }), [0, 0, lip - 6]);
  m.add(shade(water, 0.95), plate(ring(l - 30, 10), 2), [0, 0, lip - 11]);
  m.add(shade(water, 0.9), plate(ring(l - 14, 12), 14, { holes: [ring(l - 16.4, 11)] }), [0, 0, lip - 5]);
  for (const [x, y] of [[-0.31, 0.62], [-0.31, 0.74], [-0.2, 0.83], [0, 0.83], [0.2, 0.83], [0.31, 0.74], [0.31, 0.62]] as Pair[]) {
    m.cylinder(CHROME, [2, 1], [l * x, h * y - 2, lip - 4.6], { axis: 'z', sides: 16, round: 0.3 });
    m.cylinder(LACQUER, [0.9, 0.5], [l * x, h * y - 0.9, lip - 3.9], { axis: 'z', sides: 12 });
  }
  m.box(LACQUER, [13, 3.6, 0.8], [0, h - 6.6, w / 2 - 0.7], { r: 0.6 });
  m.label(print('#FFFFFF', 0.2), printed('washer'), [0, h - 4.8, w / 2 - 0.26], { size: [9, 2.2] });
  for (const x of [-1, 1]) {
    m.pad(CHARCOAL, [10, 4, 1.6], [x * l * 0.27, h - 6.8, w / 2 - 1], { r: 0.7, puff: 0.5 });
  }
  // The cover, folded in half over the lower part.
  m.box(cover, [l - 2, h * 0.47, 3.6], [0, 1.2, w / 2 - 2.4], { r: 1.6, seg: 2 });
  m.box(shade(cover, 1.12), [l - 6, 0.6, 0.6], [0, h * 0.24, w / 2 - 0.8], { r: 0.3 });
  for (const x of [-0.3, 0.3]) {
    m.box(ORANGE_PAINT, [2.2, h * 0.53, 0.5], [l * x, 1, w / 2 - 0.5], { r: 0.2 });
    m.box(CHROME, [3, 2.4, 0.8], [l * x, h * 0.37, w / 2 - 0.4], { r: 0.3 });
  }
};

const safe: Draw = (m, { l, h, w }) => {
  m.box(SAFE_GREEN, [l, h - 1.6, w - 2.4], [0, 1.6, -1.2], { r: 0.9, seg: 2 });
  m.box(shade(SAFE_GREEN, 1.12), [l - 4, h - 6.4, 1.6], [0, 4, w / 2 - 2.6], { r: 0.6 });
  // A gold line around the door, with cut corners.
  const [a, b, c] = [l / 2 - 4.4, h / 2 - 6, 2.4];
  const line: Triple[] = [[a - c, b, 0], [a, b - c, 0], [a, c - b, 0], [a - c, -b, 0], [c - a, -b, 0], [-a, c - b, 0], [-a, b - c, 0], [c - a, b, 0]];
  m.within([0, h / 2 + 0.8, w / 2 - 1.78], [0, 0, 0], () => m.tube(BRASS, line, 0.22, { closed: true, sides: 5 }));
  // The dial and the wheel.
  m.cylinder(BRASS, [2.9, 0.5], [0, h * 0.64, w / 2 - 1.6], { axis: 'z', sides: 28, round: 0.15 });
  m.cylinder(LACQUER, [2.4, 0.8], [0, h * 0.64 + 0.5, w / 2 - 1.3], { axis: 'z', sides: 28, round: 0.2 });
  m.cylinder(CHROME, [1.1, 1.3], [0, h * 0.64 + 1.8, w / 2 - 0.9], { axis: 'z', sides: 16, round: 0.3 });
  m.box(ENAMEL, [0.25, 0.9, 0.1], [0, h * 0.64 + 4.2, w / 2 - 0.86]);
  m.cylinder(CHROME, [1.5, 1.7], [0, h * 0.46, w / 2 - 1.2], { axis: 'z', sides: 16, round: 0.3 });
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const tip: Triple = [Math.cos(turn) * 4.8, h * 0.46 + 1.5 + Math.sin(turn) * 4.8, w / 2 - 0.65];
    m.rod(CHROME, [[0, h * 0.46 + 1.5, w / 2 - 0.65], tip], 0.42, { sides: 8 });
    m.ball(CHROME, [0.65, 0.65, 0.65], [tip[0], tip[1] - 0.65, tip[2]], { sides: 10 });
  }
  for (const y of [0.16, 0.5, 0.84]) {
    m.cylinder(CHROME, [0.9, 5], [l / 2 - 1, h * y - 2.5, w / 2 - 1.8], { sides: 12, round: 0.2 });
  }
  for (const x of [-1, 1]) {
    m.box(LACQUER, [4, 2, w - 5], [x * (l / 2 - 3), 0, -1]);
  }
};

const treadmill: Draw = (m, { l, h, w }) => {
  const foot = -w / 2 + 3;
  for (const x of [-1, 1]) {
    m.box(IRON, [3, 2.6, w - 1], [x * (l / 2 - 1.9), 0.4, 0], { r: 0.8, seg: 2 });
    m.tube(ALUMINIUM, bend([[x * (l / 2 - 1.9), 2, foot + 11], [x * (l / 2 - 1.9), h - 13, foot + 15], [x * (l / 2 - 1.9), h - 8, foot + 16]], 3), 1.5, { sides: 10 });
    m.tube(RUBBER, bend([[x * (l / 2 - 2), h - 14, foot + 14.6], [x * (l / 2 - 2), h - 12.4, w / 2 - 1.2], [x * (l / 2 - 4), h - 17, w / 2 - 1.4]], 3), 1.1, { sides: 9 });
    m.cylinder(PLASTIC, [1.5, 1.2], [x * (l / 2 - 1.9), 0, -w / 2 + 1.7], { axis: 'x', sides: 12 });
  }
  // The running deck, folded up between the posts, its belt to the front.
  m.within([0, 3.4, foot + 5.6], [-5, 0, 0], () => {
    m.box(IRON, [l - 8, h - 15, 3], [0, 0, 0], { r: 1 });
    m.box(RUBBER, [l - 15, h - 18, 0.7], [0, 1.6, 1.5], { r: 0.3 });
    m.box({ ...RUBBER, color: '#34363C' }, [l - 16, h - 19, 0.2], [0, 2, 1.85]);
    for (const x of [-1, 1]) {
      m.box(ALUMINIUM, [3, h - 16, 1.2], [x * (l / 2 - 6), 0.6, 1.3], { r: 0.4 });
    }
    m.box(PLASTIC, [l - 7, 8, 5.6], [0, -0.6, 0.2], { r: 1.8, seg: 2 });
    for (const x of [-1, 1]) {
      m.box(ORANGE_PAINT, [0.5, h - 20, 0.1], [x * (l / 2 - 8.4), 2.4, 2]);
    }
  });
  // The console, with its screen and the red clip.
  m.within([0, h - 11, foot + 17], [-24, 0, 0], () => {
    m.box(PLASTIC, [l - 3, 10.6, 3], [0, 0, 0], { r: 1.3, seg: 2 });
    m.box(SCREEN, [l * 0.42, 6.4, 0.3], [0, 2.2, 1.45], { r: 0.4 });
    m.label(print('#FFFFFF', 0.15), printed('bike'), [0, 5.4, 1.66], { size: [l * 0.38, 5.6] });
    for (const x of [-1, 1]) {
      m.cylinder(IRON, [2.1, 0.6], [x * l * 0.34, 3.4, 1.4], { axis: 'z', sides: 16 });
    }
    m.box(RED_PAINT, [1.8, 1.2, 0.6], [0, 0.7, 1.5], { r: 0.2 });
  });
};

const exerciseBike: Draw = (m, { l, h, w }) => {
  for (const x of [-1, 1]) {
    m.cylinder(IRON, [1.2, w], [x * (l / 2 - 1.4), 0, 0], { axis: 'z', sides: 12, round: 0.3 });
    m.cylinder(RUBBER, [1.4, 1.8], [x * (l / 2 - 1.4), 0, w / 2 - 0.9], { axis: 'z', sides: 12 });
    m.cylinder(RUBBER, [1.4, 1.8], [x * (l / 2 - 1.4), 0, -w / 2 + 0.9], { axis: 'z', sides: 12 });
  }
  const wheel: Triple = [l / 2 - 11.4, 11.6, 0];
  m.rod(LACQUER, [[-l / 2 + 3, 1.8, 0], [l / 2 - 3, 1.8, 0]], 1.3, { sides: 10 });
  m.rod(LACQUER, [[-3, 2.6, 0], [-9.6, h * 0.58, 0]], 1.8, { sides: 12 });
  m.rod(LACQUER, [[2, 3, 0], [l / 2 - 10, h * 0.66, 0]], 1.9, { sides: 12 });
  m.rod(LACQUER, [[l / 2 - 3.6, 2.4, 0], [l / 2 - 10, h * 0.6, 0]], 1.4, { sides: 10 });
  // The flywheel with its red rim, the guard, the cranks.
  m.within([wheel[0], wheel[1], 0], [90, 0, 0], () => {
    m.turned(LACQUER, [[0, -1.2], [8.8, -1.2], [8.8, 1.2], [0, 1.2]], [0, 0, 0], { sides: 34 });
    m.turned(RED_PAINT, [[8.8, -1.3], [9.6, -1.3], [9.6, 1.3], [8.8, 1.3]], [0, 0, 0], { sides: 34 });
    m.turned(CHROME, [[0, 1.2], [3.2, 1.2], [3.2, 1.6], [0, 1.6]], [0, 0, 0], { sides: 20 });
  });
  m.box(PLASTIC, [17, 6.6, 3.4], [-0.4, 9.4, 3], { r: 1.6, seg: 2, turn: [0, 0, 8] });
  for (const z of [-1, 1]) {
    m.rod(CHROME, [[-3.4, 12.2, z * 4.8], [-3.4 + z * 4.6, 12.2 - z * 4.2, z * 5.4]], 0.6, { sides: 8 });
    m.box(PLASTIC, [4.2, 1.1, 3.4], [-3.4 + z * 4.6, 11.6 - z * 4.2, z * 7.6], { r: 0.4 });
  }
  const saddle = warp(roundedBox([11, 2.6, 8], { r: 1.2, seg: 2, cell: 2 }), ([x, y, z]) => [x, y, z * (x > 0 ? 1 - (x / 5.5) * 0.66 : 1)]);
  m.rod(CHROME, [[-9.4, h * 0.55, 0], [-10.6, h * 0.71, 0]], 1, { sides: 10 });
  m.add(shade(LACQUER, 1.4), { ...saddle, height: 2.6 }, [-10, h * 0.7, 0]);
  // The bars and the screen.
  m.rod(CHROME, [[l / 2 - 10, h * 0.62, 0], [l / 2 - 10.6, h * 0.78, 0]], 1, { sides: 10 });
  m.tube(RUBBER, bend([[l / 2 - 17, h * 0.83, -8], [l / 2 - 9.6, h * 0.79, -8], [l / 2 - 9.6, h * 0.79, 8], [l / 2 - 17, h * 0.83, 8]], 3), 0.85, { sides: 9 });
  m.rod(LACQUER, [[l / 2 - 9.6, h * 0.78, 0], [l / 2 - 5.6, h * 0.87, 0]], 0.9, { sides: 8 });
  m.within([l / 2 - 6.6, h - 11.2, 0], [0, -90, 0], () => m.within([0, 0, 0], [-12, 0, 0], () => {
    m.box(LACQUER, [w - 2, 11, 1.2], [0, 0, 0], { r: 0.55, seg: 2 });
    m.label(print('#FFFFFF', 0.12), printed('bike'), [0, 5.5, 0.66], { size: [w - 3.4, 9.6] });
  }));
};

const lawnMower: Draw = (m, { l, h, w }) => {
  const deck = warp(roundedBox([l - 7, 5.4, w - 5], { r: 2.2, seg: 2, cell: 3 }), ([x, y, z]) => [x, y, z * (1 - 0.16 * Math.max(0, x / 14) ** 2)]);
  m.add(RED_PAINT, { ...deck, height: 5.4 }, [0, 3.4, 0]);
  m.cylinder(shade(RED_PAINT, 0.9), [7.4, 1.4], [0.6, 8.4, 0], { sides: 26, round: 0.5 });
  for (const x of [-1, 1]) {
    const r = x < 0 ? 4.4 : 3.6;
    for (const z of [-1, 1]) {
      m.cylinder(RUBBER, [r, 2.2], [x * (l / 2 - r - 0.2), 0, z * (w / 2 - 1.2)], { axis: 'z', sides: 24, round: 0.5 });
      m.cylinder(WHITE_PAINT, [r * 0.56, 2.4], [x * (l / 2 - r - 0.2), r * 0.44, z * (w / 2 - 1.2)], { axis: 'z', sides: 18, round: 0.3 });
    }
  }
  // The engine: a finned block, the pull start, the tank, the filter.
  m.box(IRON, [10, 4.6, 9], [0.6, 9.6, 0], { r: 0.8 });
  for (let i = 0; i < 4; i += 1) {
    m.box(ALUMINIUM, [4.4, 0.5, 7.4], [6.6, 10 + i * 1.05, 0], { r: 0.15 });
  }
  m.cylinder(LACQUER, [5.2, 3.2], [0.4, 14, 0], { sides: 26, round: 0.9 });
  m.cylinder(shade(GREY_PLASTIC, 0.8), [3, 0.7], [0.4, 17, 0], { sides: 22, round: 0.2 });
  m.box(shade(RED_PAINT, 0.95), [5, 4.4, 8], [-6.4, 11.6, 0], { r: 1.3, seg: 2 });
  m.cylinder(LACQUER, [1.3, 0.9], [-6.4, 15.9, 1.6], { sides: 14, round: 0.2 });
  // The handle, folded down over it, with its foam grip.
  for (const z of [-1, 1]) {
    m.tube(IRON, bend([[-l / 2 + 5, 7.4, z * (w / 2 - 4.4)], [-l / 2 + 2.4, h - 6, z * (w / 2 - 3.6)], [l / 2 - 5, h - 1.4, z * (w / 2 - 3.6)]], 4), 0.62, { sides: 8 });
    m.cylinder(ORANGE_PAINT, [1, 0.8], [-l / 2 + 3.3, h - 9, z * (w / 2 - 3.1)], { axis: 'z', sides: 12 });
  }
  m.rod(RUBBER, [[l / 2 - 5, h - 1.1, -(w / 2 - 3.8)], [l / 2 - 5, h - 1.1, w / 2 - 3.8]], 1.05, { sides: 10 });
  m.rod(CHROME, [[l / 2 - 8.4, h - 0.5, -(w / 2 - 4.4)], [l / 2 - 8.4, h - 0.5, w / 2 - 4.4]], 0.36, { sides: 6 });
};

const grill: Draw = (m, { l, h, w }) => {
  const wide = l * 0.56;
  const shelf = h * 0.7;
  // The cart: two doors, a gas bottle beside them, wheels at one end.
  m.box(shade(LACQUER, 1.5), [wide, shelf - 9, w - 5], [0, 4, 0], { r: 0.5 });
  for (const x of [-1, 1]) {
    m.box(shade(STEEL, 0.92), [wide / 2 - 0.8, shelf - 11, 0.8], [x * (wide / 4), 5, w / 2 - 2.4], { r: 0.4 });
    m.box(CHROME, [0.7, 6, 0.8], [x * 1.6, shelf * 0.55, w / 2 - 1.8], { r: 0.3 });
  }
  m.cylinder(RUBBER, [3.6, 1.8], [-wide / 2 + 1, 0, w / 2 - 3.4], { axis: 'z', sides: 22, round: 0.4 });
  m.cylinder(RUBBER, [3.6, 1.8], [-wide / 2 + 1, 0, -w / 2 + 3.4], { axis: 'z', sides: 22, round: 0.4 });
  m.cylinder(shade(GREY_PLASTIC, 1.1), [1.7, 2], [-wide / 2 + 1, 1.9, w / 2 - 3.4], { axis: 'z', sides: 16 });
  for (const z of [-1, 1]) {
    m.cylinder(LACQUER, [0.9, 4.4], [wide / 2 - 1.6, 0, z * (w / 2 - 4)], { sides: 10 });
  }
  // The bowl, the front with its knobs, the shelves.
  m.box(LACQUER, [wide + 2, 6, w - 1.2], [0, shelf - 5.4, -0.6], { r: 1, seg: 2 });
  m.box(STEEL, [wide + 2, 4.6, 1.4], [0, shelf - 5, w / 2 - 1.2], { r: 0.5 });
  for (let i = 0; i < 4; i += 1) {
    m.cylinder(LACQUER, [1.2, 1.3], [(i - 1.5) * wide * 0.22, shelf - 3.9, w / 2 - 0.65], { axis: 'z', sides: 16, round: 0.2 });
    m.box(RED_PAINT, [0.25, 1, 0.1], [(i - 1.5) * wide * 0.22, shelf - 3.1, w / 2 - 0.02]);
  }
  const side = (l - wide - 2) / 2;
  for (const x of [-1, 1]) {
    m.box(STEEL, [side, 1.6, w - 4], [x * (l / 2 - side / 2), shelf - 2.4, 0], { r: 0.6 });
    m.rod(LACQUER, [[x * (l / 2 - 1.4), shelf - 2.4, 0], [x * (wide / 2 + 0.6), shelf - 9, 0]], 0.5, { sides: 7 });
  }
  m.rod(CHROME, [[l / 2 - 3, shelf - 2.8, -5], [l / 2 - 3, shelf - 2.8, 7]], 0.4, { sides: 7 });
  for (const z of [0, 3, 6]) {
    m.rod(z === 3 ? TEAK : CHROME, [[l / 2 - 3.4, shelf - 3, z], [l / 2 - 3.6, shelf - 14, z]], 0.45, { end: 0.7, sides: 7 });
  }
  // The lid: a half round hood with a thermometer and a long handle.
  const arch = (r: number, rise: number): Pair[] => Array.from({ length: 19 }, (_, i) => {
    const turn = (i / 18 - 0.5) * Math.PI;
    return [Math.sin(turn) * r, Math.cos(turn) * rise];
  });
  m.plate(paintOf('#20544F', 0.24), arch(w / 2 - 2, h - shelf - 1), [0, shelf + 0.2, 0], { depth: wide, plane: 'side' });
  for (const x of [-1, 1]) {
    m.plate(LACQUER, arch(w / 2 - 1.4, h - shelf - 0.4), [x * (wide / 2 + 0.3), shelf + 0.2, 0], { depth: 1.8, plane: 'side', bevel: 0.5 });
  }
  m.within([0, shelf + (h - shelf) * 0.62, w / 2 - 4.7], [-42, 0, 0], () => {
    m.cylinder(CHROME, [2, 0.5], [0, 0, 0.4], { axis: 'z', sides: 22, round: 0.15 });
    m.cylinder(ENAMEL, [1.6, 0.2], [0, 0.4, 0.75], { axis: 'z', sides: 22 });
    m.box(RED_PAINT, [0.2, 1.3, 0.1], [0, 2, 0.88], { turn: [0, 0, -40] });
  });
  m.rod(CHROME, [[-wide * 0.42, shelf + 3.4, w / 2 - 0.5], [wide * 0.42, shelf + 3.4, w / 2 - 0.5]], 0.6, { sides: 9 });
  for (const x of [-0.4, 0.4]) {
    m.rod(CHROME, [[wide * x, shelf + 3.4, w / 2 - 0.5], [wide * x, shelf + 3.6, w / 2 - 2.6]], 0.45, { sides: 7 });
  }
};

const golfBag: Draw = (m, { l, h }) => {
  const r = h / 2 - 1;
  const bag = paintOf('#1F4B3F', 0.6);
  const [foot, mouth] = [-l / 2, l * 0.2];
  // Lying on its side, the mouth to the right.
  m.turned(bag, [[0, 0], [r - 0.6, 0], [r, 1], [r * 0.94, (mouth - foot) * 0.5], [r, mouth - foot]], [foot, r + 0.4, 0], { axis: 'x', sides: 22 });
  for (const [at, wide] of [[0, 2.4], [0.72, 1.6], [0.965, 2.2]] as Pair[]) {
    m.turned(CREAM, [[r, 0], [r + 0.45, 0.3], [r + 0.45, wide - 0.3], [r, wide]], [foot + (mouth - foot) * at, r + 0.4, 0], { axis: 'x', sides: 22 });
  }
  m.turned(LACQUER, [[r - 0.4, 0], [0, 0.1]], [mouth + 0.3, r + 0.4, 0], { axis: 'x', sides: 22 });
  m.box(shade(bag, 1.2), [13, 6.4, 3], [foot + 12, r - 2.4, r - 0.6], { r: 1.3, seg: 2 });
  m.box(shade(bag, 1.2), [9, 5.4, 2.6], [foot + 25.4, r - 1.6, r - 0.5], { r: 1.1, seg: 2 });
  m.box(BRASS, [10, 0.4, 0.3], [foot + 12, r + 2.6, r + 0.95]);
  m.tube(CREAM, [[foot + 6, h - 2.4, -1], [foot + 13, h - 0.9, 2], [foot + 24, h - 0.9, 2], [foot + 31, h - 2.4, -1]], 0.75, { smooth: 14, sides: 7 });
  // The clubs: woods in knitted socks, irons, a putter.
  const clubs: [number, number, number, Finish | null][] = [
    [2.4, 2.2, 13.4, TEAL], [-2.6, 2.6, 12.4, MUSTARD], [0, -0.4, 10.6, null], [3.2, -1.6, 9.4, null], [-3.4, -1.4, 11, null], [0.6, 3.6, 9, null],
  ];
  for (const [y, z, reach, sock] of clubs) {
    const tip: Triple = [Math.min(l / 2 - 1.8, mouth + reach), r + 0.4 + y * 1.1, z * 1.1];
    m.rod(CHROME, [[mouth - 2, r + 0.4 + y * 0.8, z * 0.8], tip], 0.32, { sides: 6 });
    if (sock) {
      m.ball(sock, [2.5, 1.9, 2.1], [tip[0] - 0.7, tip[1] - 1.9, tip[2]], { sides: 12 });
    } else {
      m.box(CHROME, [1.1, 3, 1.9], [tip[0], tip[1] - 1.5, tip[2] + 0.7], { r: 0.4, turn: [18, 0, 14] });
    }
  }
};

const aquarium: Draw = (m, { l, h, w }) => {
  m.box(LACQUER, [l, 1.6, w], [0, 0, 0], { r: 0.4 });
  const rim = (long: number, wide: number, r: number): Pair[] => rounded(long, wide, r, 3);
  m.plate(LACQUER, rim(l, w, 0.6), [0, h - 0.6, 0], { depth: 1.2, plane: 'plan', bevel: 0.25, holes: [rim(l - 2.2, w - 2.2, 0.3)] });
  m.box(LACQUER, [1.6, 1, w - 1.4], [0, h - 1.1, 0]);
  m.box({ color: '#5F8FA6', rough: 0.5, metal: 0, grain: 0 }, [l - 1.6, h - 2, 0.4], [0, 1.2, -w / 2 + 0.7]);
  m.box({ ...SOIL, color: '#D9C39A' }, [l - 1.6, 2.4, w - 1.6], [0, 1.2, 0], { r: 0.5, cell: 5 });
  // What was left in: a castle, a rock and the plastic weeds.
  const keep: Finish = { color: '#D98E5F', rough: 0.9, metal: 0, grain: 4 };
  m.box(keep, [6, 7, 5], [-l * 0.2, 3.2, -1], { r: 0.3 });
  for (const x of [-3.4, 3.4]) {
    m.cylinder(keep, [1.7, 9.4], [-l * 0.2 + x, 3.2, -1], { sides: 12 });
    m.turned(shade(RED_PAINT, 0.85), [[2.2, 0], [0, 3.4]], [-l * 0.2 + x, 12.6, -1], { sides: 12 });
  }
  m.box(LACQUER, [2, 3, 0.3], [-l * 0.2, 3.2, 1.6], { r: 0.4 });
  m.ball({ ...SOIL, color: '#8C8D8F' }, [4, 2.6, 3], [l * 0.24, 2.6, 1], { sides: 9 });
  for (let i = 0; i < 9; i += 1) {
    const [x, z] = [l * 0.06 + ((i * 7) % 5) * 3.9, -4.6 + ((i * 5) % 3) * 1.7];
    const tall = 7 + ((i * 3) % 4) * 2.1;
    m.tube(paintOf(i % 2 ? '#4F9A6B' : '#7FB65A', 0.6), [[x, 3, z], [x + 0.9, 3 + tall * 0.4, z + 0.3], [x - 0.5, 3 + tall * 0.75, z], [x + 0.5, 3 + tall, z + 0.2]], 0.55, { smooth: 7, end: 0.12, sides: 5 });
  }
  const glass: Finish = { color: '#CFE9EE', rough: 0.05, metal: 0, grain: 0 };
  for (const z of [-1, 1]) {
    m.pane(glass, roundedBox([l - 0.6, h - 2, 0.35]), [0, 1.2, z * (w / 2 - 0.3)]);
    m.pane(glass, roundedBox([0.35, h - 2, w - 0.6]), [z * (l / 2 - 0.3), 1.2, 0]);
  }
  const tape = printed('fragile', [0, 0, 0.99, 1]);
  m.label(FRAGILE, tape, [0, h * 0.66, w / 2 + 0.02], { size: [l - 0.4, 2.6], roll: 0 });
  m.label(FRAGILE, printed('fragile', [0, 0, 0.42, 1]), [-l / 2 - 0.02, h * 0.66, 0], { size: [w - 0.4, 2.6], facing: 'left' });
  m.label(FRAGILE, printed('fragile', [0, 0, 0.42, 1]), [l / 2 + 0.02, h * 0.66, 0], { size: [w - 0.4, 2.6], facing: 'right' });
};

// One broad leaf, bent over its length and folded along its rib. It grows from its base toward +x.
function leaf(m: Model, finish: Finish, [long, wide]: Pair, { at, turn, droop }: { at: Triple; turn: Triple; droop: number }): void {
  const outline: Pair[] = Array.from({ length: 13 }, (_, i): Pair => {
    const t = i / 12;
    return [t * long, (wide / 2) * Math.sin(Math.PI * t ** 0.72) ** 0.8];
  });
  const shape = [...outline, ...outline.slice(1, -1).reverse().map(([x, y]): Pair => [x, -y])];
  const blade = warp(plate(shape, 0.22), ([x, y, z]) => {
    const t = x / long;
    return [x * (1 - droop * 0.1 * t), z + Math.abs(y) * 0.3 - droop * t * t * long * 0.42, y];
  });
  // The board lies in x and y; the bend above lays it flat, so its faces swap sides.
  m.within(at, turn, () => m.add(finish, { ...blade, height: 0 }));
}

const plant: Draw = (m, { l, h, w }, look) => {
  const pot = look.pick([TERRACOTTA, WHITE_PAINT, TERRACOTTA]);
  const r = Math.min(l, w) * 0.32;
  const tall = h * 0.25;
  m.turned(pot, [[0, 0], [r * 0.7, 0], [r * 0.76, 0.6], [r * 0.95, tall - 2.2], [r * 1.06, tall - 2.2], [r * 1.08, tall], [r * 0.93, tall], [r * 0.9, tall - 1.4]], [0, 0, 0], { sides: 26 });
  m.cylinder({ ...SOIL, color: '#4A3527' }, [r * 0.92, 0.6], [0, tall - 1.8, 0], { sides: 20 });
  const bark: Finish = { color: '#7B5C3E', rough: 0.85, metal: 0, grain: 1 };
  const stems: Triple[][] = [
    [[0.4, tall - 1.6, 0], [1.2, h * 0.45, 0.8], [0.2, h * 0.68, 0.2], [0.8, h * 0.86, 0]],
    [[-1.4, tall - 1.6, 0.6], [-2.4, h * 0.4, 1.4], [-3.2, h * 0.6, 1]],
  ];
  stems.forEach((stem) => m.tube(bark, stem, 0.7, { smooth: 10, end: 0.35, sides: 7 }));
  const greens = [LEAF, shade(LEAF, 1.2), shade(LEAF, 0.86), { ...shade(LEAF, 1.1), color: '#6B9A4A' }];
  const count = 21;
  for (let i = 0; i < count; i += 1) {
    const second = i % 4 === 3;
    const t = i / (count - 1);
    const height = second ? h * (0.36 + t * 0.24) : h * (0.36 + t * 0.5);
    const turn = i * 137.5 + (hash(look.kind) % 7);
    const long = (Math.min(l, w) / 2 - 0.6) * (1.11 - 0.2 * t) * (second ? 0.98 : 1);
    leaf(m, greens[(i * 3) % 4], [long, long * 0.64], {
      at: [second ? -2.8 : 0.7, height, second ? 1.1 : 0.3], turn: [0, turn, 22 + t * 42 - (i % 3) * 9], droop: 1.05 - t * 0.5,
    });
  }
  leaf(m, greens[1], [h * 0.15, h * 0.07], { at: [0.7, h * 0.86, 0], turn: [0, 40, 82], droop: 0.2 });
};

export const YARD: Record<string, Draw> = {
  hot_tub: hotTub, gun_safe: safe, treadmill, exercise_bike: exerciseBike, lawn_mower: lawnMower, grill, golf_bag: golfBag, aquarium, plant,
};
