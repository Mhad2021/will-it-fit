// Music and games: the pianos, a guitar in its case, the arcade cabinet, and the tables for pool and ping pong.

import { printed } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import {
  BLUE_PAINT, BRASS, CHROME, DARK_WOOD, DUSK, ENAMEL, GREY_PLASTIC, IRON, IVORY, LACQUER, NAVY, ORANGE_PAINT, paintOf, PINE, PLASTIC, print,
  RED_PAINT, RUBBER, shade, STEEL, WALNUT, YELLOW_PAINT,
} from '../palette.ts';
import type { Model } from './kit.ts';
import { curve } from './solids.ts';
import type { Pair, Triple } from './solids.ts';
import { panel } from './storage.ts';
import type { Draw } from './types.ts';

// White keys side by side with the black ones over them in twos and threes.
function keyboard(m: Model, count: number, { wide, deep, at: [x, y, z] }: { wide: number; deep: number; at: Triple }): void {
  const key = wide / count;
  m.box(DARK_WOOD, [wide + 0.4, 0.8, deep], [x, y - 0.7, z]);
  for (let i = 0; i < count; i += 1) {
    const left = x - wide / 2 + key * i;
    m.box(IVORY, [key - 0.14, 0.75, deep], [left + key / 2, y, z]);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < count - 1) {
      m.box(LACQUER, [key * 0.56, 0.8, deep * 0.62], [left + key, y + 0.55, z - deep * 0.18]);
    }
  }
}

const uprightPiano: Draw = (m, { l, h, w }) => {
  const body = shade(WALNUT, 0.86);
  const deck = h * 0.56;
  m.box(body, [l - 2.4, h - 4.4, w * 0.5], [0, 3, -w / 2 + w * 0.25 + 0.3], { r: 0.4 });
  m.box(body, [l, 1.7, w * 0.56], [0, h - 1.7, -w / 2 + w * 0.28], { r: 0.6, seg: 2 });
  for (const x of [-1, 1]) {
    m.box(body, [2, h - 2, w * 0.52], [x * (l / 2 - 1.2), 0.6, -w / 2 + w * 0.26], { r: 0.5 });
    // The cheeks of the keyboard, the legs under them and their feet.
    m.box(body, [2, 5.6, w * 0.5], [x * (l / 2 - 1.2), deck - 3, w / 2 - w * 0.26], { r: 0.8, seg: 2 });
    m.turned(body, [[1.6, 0], [1.6, 1.6], [0.9, 2.6], [1.5, 6], [1.9, deck * 0.55], [1.2, deck * 0.78], [1.7, deck * 0.86], [1.7, deck - 3]], [x * (l / 2 - 1.8), 1.6, w / 2 - 3.2], { sides: 14 });
    m.box(body, [2.6, 1.9, w - 0.6], [x * (l / 2 - 1.6), 0, 0], { r: 0.6 });
  }
  m.box(body, [l - 3.6, 2, w * 0.46], [0, deck - 3, w / 2 - w * 0.24], { r: 0.4 });
  m.box(body, [l - 4, 1.2, 1.4], [0, deck - 1.4, w / 2 - 1.2], { r: 0.4 });
  keyboard(m, 36, { wide: l - 6.4, deep: 6, at: [0, deck - 0.9, w / 2 - 5.4] });
  // The fall, folded back over the keys, with the maker's name in brass.
  m.box(shade(body, 1.12), [l - 4.4, 4.6, 0.9], [0, deck - 0.2, 0.7], { r: 0.4, turn: [-14, 0, 0] });
  m.box(BRASS, [8, 0.7, 0.2], [0, deck + 1.9, 0.9], { turn: [-14, 0, 0] });
  panel(m, shade(body, 1.1), [l - 5, h - deck - 7.4], [0, deck + 4.4, 0.7]);
  panel(m, shade(body, 1.06), [l - 7, deck - 9], [0, 4.4, 0.9]);
  // The desk for the music, with a tune left on it.
  m.box(shade(body, 1.2), [l * 0.46, 0.7, 2.2], [0, deck + 6.4, 2], { r: 0.3 });
  m.box(shade(IVORY, 1.02), [7.4, 9, 0.15], [-3.9, deck + 7, 1.7], { turn: [-9, 5, 1] });
  m.box(shade(IVORY, 0.98), [7.4, 9, 0.15], [3.9, deck + 7, 1.7], { turn: [-9, -5, -1] });
  m.box(body, [l - 5, 4.4, 1.6], [0, 0.6, 0.6], { r: 0.3 });
  for (const x of [-3, 0, 3]) {
    m.box(BRASS, [1.3, 0.5, 4.4], [x, 2.2, 3], { r: 0.25, turn: [7, 0, 0] });
  }
};

// The outline of a grand seen from above, stood on its long straight side as movers carry it, its keys to the left.
function grandOutline(l: number, h: number): Pair[] {
  const bend: Triple[] = [
    [l * 0.47, h * 0.09, 0], [l * 0.495, h * 0.22, 0], [l * 0.42, h * 0.38, 0], [l * 0.26, h * 0.5, 0], [l * 0.1, h * 0.66, 0],
    [-l * 0.06, h * 0.88, 0], [-l * 0.27, h * 0.985, 0], [-l / 2 + 8, h * 0.985, 0],
  ];
  return [[l * 0.44, h * 0.05], ...curve(bend, 28).map(([x, y]): Pair => [x, y]), [-l / 2 + 8, h * 0.05]];
}

// The height of that outline above a place along it.
function riseAt(outline: Pair[], x: number): number {
  const over = outline.findIndex((point, i) => i > 0 && (point[0] - x) * (outline[i - 1][0] - x) <= 0);
  const [a, b] = [outline[over - 1], outline[over]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
}

const grandPiano: Draw = (m, { l, h, w }) => {
  const outline = grandOutline(l, h);
  const back = -w / 2 + 0.6;
  // The skid it rides on, and the blanket between them.
  m.box(shade(PINE, 0.92), [l, 1.5, w - 1], [0, 0, 0], { r: 0.3 });
  m.box(DUSK, [l - 2, 1.8, w - 4.4], [0, 1.4, 0], { r: 0.8 });
  m.plate(LACQUER, outline, [0, 0, -0.6], { depth: 13, bevel: 0.7 });
  m.plate(shade(LACQUER, 1.6), outline.map(([x, y]): Pair => [x * 0.985 + 0.2, y * 0.975 + 0.8]), [0, 0, 6.5], { depth: 1.4, bevel: 0.5 });
  // The key end: a bed, a cheek at each side, and the keys running up between them.
  const [low, high] = [h * 0.05, h * 0.995];
  m.box(LACQUER, [9, high - low, 6], [-l / 2 + 4.6, low, -3.4], { r: 0.6 });
  m.box(LACQUER, [9, 3.4, 13], [-l / 2 + 4.6, low, -0.4], { r: 0.9, seg: 2 });
  m.box(LACQUER, [9, 3.4, 13], [-l / 2 + 4.6, high - 3.4, -0.4], { r: 0.9, seg: 2 });
  m.box(LACQUER, [1.2, high - low - 6, 3], [-l / 2 + 0.7, low + 3, -0.4], { r: 0.4 });
  m.within([-l / 2 + 4.4, (low + high) / 2, 0], [0, 0, -90], () => m.within([0, 0, 0], [90, 0, 0], () => {
    keyboard(m, 29, { wide: high - low - 7.2, deep: 6.2, at: [0, 0, 0] });
  }));
  m.box(BRASS, [0.3, 8, 0.4], [-l / 2 + 9, h * 0.44, 6.6], { r: 0.1 });
  // Its three legs, off and tied flat behind.
  for (const [x, y] of [[-l * 0.3, h * 0.16], [-l * 0.13, h * 0.16], [l * 0.04, h * 0.14]] as Pair[]) {
    m.turned(LACQUER, [[1.4, 0], [1.4, 1.2], [1, 2.4], [2, 16], [2.4, 20], [2.4, 22]], [x, y, back + 2.6], { sides: 12 });
  }
  for (const x of [-0.26, 0.2]) {
    const top = riseAt(outline, l * x);
    m.box(ORANGE_PAINT, [2, top - 1.4, 0.3], [l * x, 1.4, 7.3], { r: 0.12 });
    m.box(ORANGE_PAINT, [2, top - 1.4, 0.3], [l * x, 1.4, back], { r: 0.12 });
    m.box(ORANGE_PAINT, [2, 0.3, 7.4 - back], [l * x, top - 0.1, (7.4 + back) / 2], { r: 0.12, turn: [0, 0, x > 0 ? -39 : -9] });
  }
};

// A hard case lying on its long edge: two rounded bouts, a waist and a neck.
const guitar: Draw = (m, { l, h, w }) => {
  const half: Pair[] = [
    [-l / 2, h * 0.5], [-l * 0.488, h * 0.8], [-l * 0.42, h * 0.97], [-l * 0.33, h * 0.995], [-l * 0.23, h * 0.9], [-l * 0.16, h * 0.82],
    [-l * 0.08, h * 0.85], [0, h * 0.88], [l * 0.06, h * 0.78], [l * 0.11, h * 0.64], [l * 0.36, h * 0.63], [l * 0.47, h * 0.68], [l / 2, h * 0.62],
  ];
  const outline = [...half, ...half.slice(1).reverse().map(([x, y]): Pair => [x, h - y])];
  const smooth = curve(outline.map(([x, y]): Triple => [x, y, 0]), 56, true).map(([x, y]): Pair => [x, y]);
  const shell: Finish = { ...DARK_WOOD, rough: 0.7, color: '#3A2A24' };
  m.plate(shell, smooth, [0, 0, -0.1], { depth: w - 0.1, bevel: 1.5 });
  m.plate(BRASS, smooth.map(([x, y]): Pair => [x * 1.003, (y - h / 2) * 1.008 + h / 2]), [0, 0, 0.4], { depth: 0.5 });
  m.tube(shade(DARK_WOOD, 1.3), [[-6, h * 0.86, 0.8], [-6, h * 0.985, 0.8], [0, h * 0.985, 0.8], [0, h * 0.88, 0.8]], 0.55, { sides: 8 });
  for (const [x, y] of [[-l * 0.4, 0.955], [-l * 0.17, 0.82], [l * 0.24, 0.63]] as Pair[]) {
    m.box(BRASS, [2.2, 2.2, 1.5], [x, h * y - 1.7, w / 2 - 0.9], { r: 0.3 });
  }
  const badges = [[-l * 0.33, h * 0.58, 0.5, 6], [-l * 0.13, h * 0.42, 0.25, 4.6], [l * 0.02, h * 0.56, 0, 4.2]];
  badges.forEach(([x, y, from, r], i) => {
    const art = printed('stickers', [from + 0.0155, 0.27, from + 0.2445, 0.73]);
    m.label(print('#FFFFFF', 0.5), art, [x, y, w / 2 - 0.2], { size: [r, r], roll: [-12, 14, -5][i], round: true });
  });
  m.label(print('#FFFFFF', 0.4), printed('fragile', [0, 0, 0.33, 1]), [l * 0.24, h * 0.5, w / 2 - 0.2], { size: [9, 2.2] });
};

const arcadeCabinet: Draw = (m, { l, h, w }) => {
  // The side board, front to the right: z, then height.
  const side: Pair[] = [
    [-w / 2, 0], [w * 0.33, 0], [w * 0.36, h * 0.4], [w / 2, h * 0.47], [w / 2, h * 0.53], [w * 0.29, h * 0.575], [w * 0.13, h * 0.82],
    [w * 0.36, h * 0.865], [w * 0.36, h * 0.985], [w * 0.3, h], [-w * 0.36, h], [-w / 2, h * 0.92],
  ];
  for (const x of [-1, 1]) {
    m.plate(NAVY, side, [x * (l / 2 - 0.55), 0, 0], { depth: 1.1, plane: 'side', bevel: 0.2 });
  }
  m.within([-l / 2 - 0.03, h * 0.3, -w * 0.09], [0, -90, 0], () => m.label(print('#FFFFFF', 0.5), printed('arcade'), [0, 0, 0], { size: [w * 0.78, h * 0.54] }));
  m.within([l / 2 + 0.03, h * 0.3, -w * 0.09], [0, 90, 0], () => m.label(print('#FFFFFF', 0.5), printed('arcade'), [0, 0, 0], { size: [w * 0.78, h * 0.54] }));
  const inner = l - 2;
  m.box(shade(NAVY, 0.7), [inner, h * 0.98, w * 0.42], [0, 0.4, -w * 0.27]);
  m.box(shade(NAVY, 0.85), [inner, h * 0.4, w * 0.7], [0, 0.6, -w * 0.03]);
  m.box(PLASTIC, [l * 0.4, h * 0.2, 0.7], [0, h * 0.1, w * 0.335], { r: 0.3 });
  for (const x of [-1, 1]) {
    m.box(shade(ORANGE_PAINT, 1.1), [1.6, 2.6, 0.4], [x * 2.4, h * 0.24, w * 0.35], { r: 0.15 });
  }
  // The control panel, the screen above it and the lit sign on top.
  m.within([0, h * 0.505, w * 0.365], [11, 0, 0], () => {
    m.box(LACQUER, [inner, 2.4, w * 0.3], [0, -1.2, 0], { r: 0.4 });
    m.cylinder(CHROME, [0.4, 3], [-l * 0.24, 1, 0.4], { sides: 8 });
    m.ball(RED_PAINT, [1.4, 1.4, 1.4], [-l * 0.24, 3.2, 0.4], { sides: 14 });
    [RED_PAINT, YELLOW_PAINT, BLUE_PAINT, ENAMEL].forEach((cap, i) => {
      m.cylinder(cap, [1.05, 0.9], [l * 0.06 + (i % 2) * 3.4 + (i > 1 ? 1 : 0), 1, i > 1 ? 2.2 : -1.2], { sides: 14, round: 0.3 });
    });
  });
  m.within([0, h * 0.7, w * 0.2], [-17, 0, 0], () => {
    m.box(LACQUER, [inner, h * 0.27, 1], [0, -h * 0.135, -1.2]);
    m.label(print('#FFFFFF', 0.15), printed('screen'), [0, 0, -0.62], { size: [l * 0.76, h * 0.235] });
  });
  m.box(PLASTIC, [inner, h * 0.12, w * 0.3], [0, h * 0.87, w * 0.2]);
  m.label(print('#FFFFFF', 0.35), printed('marquee'), [0, h * 0.927, w * 0.36], { size: [inner, h * 0.105] });
  m.box(NAVY, [inner, 1, w * 0.7], [0, h - 1, -w * 0.02]);
};

// A slate table in its crate: boards around it, the cloth and the pockets showing between them.
const poolTable: Draw = (m, { l, h, w }) => {
  const cloth: Finish = { color: '#2E8B62', rough: 0.95, metal: 0, grain: 2 };
  m.box(cloth, [l - 10, 1, w - 10], [0, h - 3.6, 0]);
  for (const z of [-1, 1]) {
    m.box(WALNUT, [l - 3, 5, 4.6], [0, h - 6.4, z * (w / 2 - 4)], { r: 0.9, seg: 2 });
  }
  for (const x of [-1, 1]) {
    m.box(WALNUT, [4.6, 5, w - 4], [x * (l / 2 - 4), h - 6.4, 0], { r: 0.9, seg: 2 });
    for (const z of [-1, 1]) {
      m.cylinder(LACQUER, [2.7, 1.2], [x * (l / 2 - 6.6), h - 2.4, z * (w / 2 - 6.6)], { sides: 18 });
    }
  }
  for (const z of [-1, 1]) {
    m.cylinder(LACQUER, [2.5, 1.2], [0, h - 2.4, z * (w / 2 - 6.2)], { sides: 18 });
  }
  const boards = 3;
  for (let i = 0; i < boards; i += 1) {
    const y = i * (h / boards) + 0.3;
    for (const z of [-1, 1]) {
      m.box(shade(PINE, 0.95 + ((i + (z > 0 ? 1 : 0)) % 3) * 0.04), [l, h / boards - 1.3, 0.9], [0, y, z * (w / 2 - 0.45)], { r: 0.15 });
    }
    for (const x of [-1, 1]) {
      m.box(shade(PINE, 0.96 + (i % 2) * 0.05), [0.9, h / boards - 1.3, w - 1.8], [x * (l / 2 - 0.45), y, 0], { r: 0.15 });
    }
  }
  for (const x of [-0.42, 0, 0.42]) {
    m.box(shade(PINE, 0.86), [3.4, h, 1.2], [l * x, 0, w / 2 - 0.6], { r: 0.15 });
    m.box(shade(PINE, 0.86), [3.4, h, 1.2], [l * x, 0, -w / 2 + 0.6], { r: 0.15 });
  }
  for (const x of [-0.42, -0.14, 0.14, 0.42]) {
    m.box(shade(PINE, 1.02), [4, 0.9, w], [l * x, h - 0.9, 0], { r: 0.15 });
  }
  m.box(shade(PINE, 0.8), [l - 2, 1.4, w - 2], [0, 0, 0]);
  // The balls, racked and wrapped, so nobody asks what is in here.
  const colors = ['#EDB73A', '#2E5E94', '#C5362B', '#5C3B7A', '#F26B1D', '#2E7D4F', '#7B2B2B', '#17181B', '#F4EFE4', '#2B8A8A'];
  let ball = 0;
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i <= row; i += 1) {
      m.ball(paintOf(colors[ball], 0.12), [1.15, 1.15, 1.15], [l * 0.24 + row * 2, h - 2.7, (i - row / 2) * 2.3], { sides: 10 });
      ball += 1;
    }
  }
};

const pingPongTable: Draw = (m, { l, h, w }) => {
  const top = paintOf('#2F6FA8', 0.45);
  for (const z of [-1, 1]) {
    m.within([0, 7, z * 5], [z * 4, 0, 0], () => {
      m.box(top, [l, h - 7, 1.1], [0, 0, 0], { r: 0.2 });
      m.box(STEEL, [l - 3, 2, 1], [0, 6, z * -1], { r: 0.2 });
      m.box(STEEL, [l - 3, 2, 1], [0, h - 20, z * -1], { r: 0.2 });
      const face = z * 0.6;
      for (const x of [-1, 0, 1]) {
        m.box(ENAMEL, [x === 0 ? 0.3 : 0.9, h - 7, 0.1], [x * (l / 2 - 0.45), 0, face]);
      }
      m.box(ENAMEL, [l, 0.9, 0.1], [0, h - 7.9, face]);
    });
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.rod(IRON, [[x * (l / 2 - 9), 3, z * (w / 2 - 2.2)], [x * (l / 2 - 9), h * 0.42, z * 3.4]], 0.8, { sides: 8 });
      m.cylinder(RUBBER, [2.4, 1.6], [x * (l / 2 - 9), 0, z * (w / 2 - 2.4)], { axis: 'x', sides: 18, round: 0.4 });
      m.cylinder(GREY_PLASTIC, [1.2, 1.8], [x * (l / 2 - 9), 1.2, z * (w / 2 - 2.4)], { axis: 'x', sides: 12 });
    }
    m.box(IRON, [1.4, 1.4, w - 5], [x * (l / 2 - 9), 3.4, 0], { r: 0.3 });
  }
  m.box(IRON, [l - 18, 1.4, 1.4], [0, 8, 0], { r: 0.3 });
  // The net, rolled on top of the frame, and two bats tied to it.
  m.cylinder(DUSK, [1.1, l * 0.7], [0, h * 0.62, 0], { axis: 'x', sides: 10 });
};

export const MUSIC: Record<string, Draw> = {
  upright_piano: uprightPiano, grand_piano: grandPiano, guitar, arcade_cabinet: arcadeCabinet, pool_table: poolTable, ping_pong_table: pingPongTable,
};
