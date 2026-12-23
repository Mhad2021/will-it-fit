// Tables, desks and everything with drawers: walnut and oak, brass pulls, a few painted fronts.

import type { Finish } from '../palette.ts';
import {
  BLUSH, BRASS, CHROME, CREAM, DARK_WOOD, IRON, LACQUER, MUSTARD, NAVY, OAK, OAT, OLIVE_PAINT, PLASTIC, RUST, SAGE_PAINT, shade, STEEL,
  TEAK, TEAL, WALNUT, WHITE_PAINT,
} from '../palette.ts';
import type { Model } from './kit.ts';
import { legs } from './seats.ts';
import type { Pair, Triple } from './solids.ts';
import type { Draw } from './types.ts';

// An outline with round corners, for tops and panels.
export function rounded(w: number, h: number, r: number, steps = 5): Pair[] {
  const corners: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  return corners.flatMap(([x, y, quarter]) => Array.from({ length: steps + 1 }, (_, i): Pair => {
    const turn = (quarter + i / steps) * (Math.PI / 2);
    return [x * (w / 2 - r) + Math.cos(turn) * r, y * (h / 2 - r) + Math.sin(turn) * r];
  }));
}

// A cabinet without its front: two sides, a top, a bottom and a back, dark inside.
export function carcass(m: Model, finish: Finish, { l, h, w, y = 0, board = 1.1 }: { l: number; h: number; w: number; y?: number; board?: number }): void {
  for (const x of [-1, 1]) {
    m.box(finish, [board, h, w], [x * (l / 2 - board / 2), y, 0], { r: 0.25 });
  }
  m.box(finish, [l, board, w], [0, y + h - board, 0], { r: 0.35 });
  m.box(finish, [l, board, w], [0, y, 0], { r: 0.25 });
  m.box(shade(finish, 0.82), [l - board, h - board, 0.5], [0, y + board / 2, -w / 2 + 0.6]);
}

export const knob = (m: Model, finish: Finish, [x, y, z]: Triple, r = 0.75): void => {
  m.cylinder(finish, [r * 0.45, 1], [x, y - r * 0.45, z + 0.3], { axis: 'z', sides: 8 });
  m.ball(finish, [r, r, r * 0.6], [x, y - r, z + 1], { sides: 10 });
};

// A grid of drawer fronts with a dark gap around each.
function drawers(m: Model, { l, h, y, z, columns, rows, front, pulls = 2 }: {
  l: number; h: number; y: number; z: number; columns: number; rows: number; front: (row: number, column: number) => Finish; pulls?: number;
}): void {
  m.box(DARK_WOOD, [l, h, 0.6], [0, y, z - 0.9]);
  const [wide, tall] = [l / columns, h / rows];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x, foot] = [-l / 2 + wide * (column + 0.5), y + tall * row];
      m.box(front(row, column), [wide - 0.45, tall - 0.45, 1.2], [x, foot + 0.22, z - 0.4], { r: 0.3 });
      for (let pull = 0; pull < pulls; pull += 1) {
        knob(m, BRASS, [x + (pulls === 1 ? 0 : (pull - 0.5) * wide * 0.5), foot + tall / 2, z + 0.1]);
      }
    }
  }
}

const coffeeTable: Draw = (m, { l, h, w }) => {
  m.plate(WALNUT, rounded(l, w, w * 0.36, 8), [0, h - 0.8, 0], { depth: 1.6, plane: 'plan', bevel: 0.5 });
  legs(m, WALNUT, { l: l - 7, w: w - 3, h: h - 1.2, r: 1.05, lean: 3.2, inset: 2.6 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.rod(BRASS, [[x * (l / 2 - 6.1), 0, z * (w / 2 - 4.1)], [x * (l / 2 - 6.35), 1.6, z * (w / 2 - 4.25)]], 0.8, { sides: 10 });
    }
  }
  // A slatted shelf for magazines.
  for (let i = 0; i < 7; i += 1) {
    m.box(OAK, [l - 17, 0.6, 1.3], [0, 6.4, (i - 3) * 2], { r: 0.2 });
  }
  for (const x of [-1, 1]) {
    m.box(WALNUT, [1.2, 1, w - 8.6], [x * (l / 2 - 9), 5.6, 0], { r: 0.3 });
  }
};

const sideTable: Draw = (m, { l, h, w }) => {
  const r = Math.min(l, w) / 2;
  m.cylinder(OAK, [r, 1.3], [0, h - 1.7, 0], { sides: 36, round: 0.5 });
  m.turned(OAK, [[r - 0.9, 0], [r, 0.2], [r, 1], [r - 0.6, 1]], [0, h - 1, 0], { sides: 36 });
  m.cylinder(OAK, [r * 0.62, 1], [0, 7.4, 0], { sides: 28, round: 0.4 });
  for (let i = 0; i < 3; i += 1) {
    const turn = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    m.rod(OAK, [[c * (r - 1), 0, s * (r - 1)], [c * (r - 4.4), h - 1.6, s * (r - 4.4)]], 0.65, { end: 1.15, sides: 10 });
  }
};

const diningTable: Draw = (m, { l, h, w }) => {
  m.plate(TEAK, rounded(l, w, 5, 6), [0, h - 0.75, 0], { depth: 1.5, plane: 'plan', bevel: 0.45 });
  m.box(shade(TEAK, 0.88), [l - 14, 3, 1], [0, h - 4.4, w / 2 - 4.4], { r: 0.25 });
  m.box(shade(TEAK, 0.88), [l - 14, 3, 1], [0, h - 4.4, -w / 2 + 4.4], { r: 0.25 });
  for (const x of [-1, 1]) {
    m.box(shade(TEAK, 0.88), [1, 3, w - 9], [x * (l / 2 - 7), h - 4.4, 0], { r: 0.25 });
  }
  legs(m, TEAK, { l: l - 5, w: w - 4, h: h - 1.2, r: 1.5, lean: 3, inset: 1.6 });
};

const desk: Draw = (m, { l, h, w }) => {
  m.box(OAK, [l, 1.4, w], [0, h - 1.4, 0], { r: 0.45, seg: 2 });
  const wide = l * 0.3;
  m.within([l / 2 - wide / 2 - 0.6, 0, 0], [0, 0, 0], () => {
    carcass(m, WHITE_PAINT, { l: wide, h: h - 5.4, w: w - 2, y: 4 });
    drawers(m, { l: wide - 1.6, h: h - 7.6, y: 5, z: w / 2 - 1.4, columns: 1, rows: 3, front: (row) => (row === 2 ? shade(OAK, 0.98) : WHITE_PAINT), pulls: 1 });
    legs(m, OAK, { l: wide, w: w - 2, h: 4.4, r: 0.95, lean: 0.4, inset: 1.6 });
  });
  for (const z of [-1, 1]) {
    m.rod(OAK, [[-l / 2 + 1.6, 0, z * (w / 2 - 2)], [-l / 2 + 3.2, h - 1.2, z * (w / 2 - 3)]], 0.75, { end: 1.2, sides: 10 });
  }
  m.rod(OAK, [[-l / 2 + 2, 7, -w / 2 + 2.4], [-l / 2 + 2, 7, w / 2 - 2.4]], 0.55, { sides: 8 });
  m.box(shade(OAK, 0.92), [l * 0.62, 9, 0.8], [-l * 0.16, h - 10.4, -w / 2 + 3], { r: 0.25 });
};

const tvStand: Draw = (m, { l, h, w }) => {
  const foot = 6.4;
  carcass(m, WALNUT, { l, h: h - foot, w, y: foot, board: 1.2 });
  legs(m, WALNUT, { l: l - 5, w: w - 1.6, h: foot + 0.4, r: 1.05, lean: 1.3, inset: 1.4 });
  const [tall, side] = [h - foot - 2.6, l * 0.33];
  for (const x of [-1, 1]) {
    const middle = x * (l / 2 - side / 2 - 1.4);
    m.box(shade(WALNUT, 0.62), [side, tall, 0.6], [middle, foot + 1.3, w / 2 - 1.5]);
    const count = 15;
    for (let i = 0; i < count; i += 1) {
      m.box(shade(WALNUT, 1.1), [(side / count) * 0.56, tall - 0.2, 0.9], [middle + ((i + 0.5) / count - 0.5) * side, foot + 1.4, w / 2 - 0.9], { r: 0.2 });
    }
  }
  const open = l - side * 2 - 4;
  m.box(WALNUT, [open, 0.9, w - 3], [0, foot + tall * 0.52, -0.6], { r: 0.2 });
  // A record player and a few records, taped down for the road.
  m.box(shade(MUSTARD, 0.9), [open * 0.66, 2.6, w * 0.6], [-open * 0.1, foot + 1.2, 1], { r: 0.5 });
  [RUST, TEAL, CREAM, NAVY, MUSTARD, BLUSH, OAT].forEach((sleeve, i) => {
    m.box(sleeve, [0.8, 6.2, 9], [-open * 0.34 + i * 0.95, foot + tall * 0.52 + 0.9, 1.4], { r: 0.1, turn: [0, 0, -3 + i * 0.6] });
  });
};

const dresser: Draw = (m, { l, h, w }) => {
  const foot = 5.6;
  m.within([0, 0, -0.5], [0, 0, 0], () => carcass(m, WALNUT, { l, h: h - foot, w: w - 1, y: foot, board: 1.3 }));
  legs(m, WALNUT, { l: l - 4, w: w - 1.6, h: foot + 0.4, r: 1.1, lean: 1.2, inset: 1.4 });
  drawers(m, {
    l: l - 3, h: h - foot - 3, y: foot + 1.5, z: w / 2 - 1.5, columns: 2, rows: 3,
    front: (row, column) => ((row + column) % 3 === 2 ? SAGE_PAINT : (row + column) % 3 === 1 ? shade(WALNUT, 1.25) : shade(WALNUT, 1.12)),
  });
};

const nightstand: Draw = (m, { l, h, w }) => {
  const foot = 7;
  m.within([0, 0, -0.5], [0, 0, 0], () => carcass(m, WALNUT, { l, h: h - foot, w: w - 1, y: foot }));
  legs(m, WALNUT, { l: l - 2, w: w - 1.6, h: foot + 0.4, r: 0.95, lean: 1.2, inset: 1.4 });
  drawers(m, { l: l - 2.6, h: 7.4, y: h - 9, z: w / 2 - 1.5, columns: 1, rows: 1, front: () => SAGE_PAINT, pulls: 1 });
  m.box(WALNUT, [l - 2, 0.8, w - 2], [0, h - 10, 0]);
  m.box(RUST, [9, 1.4, 6.4], [-2, foot + 1.1, 1.6], { r: 0.2, turn: [0, 8, 0] });
  m.box(CREAM, [8, 1.2, 6], [-1.6, foot + 2.5, 1.4], { r: 0.2, turn: [0, -7, 0] });
};

// A raised frame on a flat door.
export function panel(m: Model, finish: Finish, [w, h]: Pair, [x, y, z]: Triple): void {
  const rail = Math.min(2.6, h * 0.17);
  m.box(shade(finish, 0.96), [w - 0.4, h - 0.4, 0.8], [x, y + 0.2, z - 0.5]);
  for (const side of [-1, 1]) {
    m.box(finish, [rail, h, 1.2], [x + side * (w / 2 - rail / 2), y, z - 0.1], { r: 0.3 });
  }
  m.box(finish, [w - rail * 2 + 0.4, rail, 1.2], [x, y, z - 0.1], { r: 0.3 });
  m.box(finish, [w - rail * 2 + 0.4, rail, 1.2], [x, y + h - rail, z - 0.1], { r: 0.3 });
}

const wardrobe: Draw = (m, { l, h, w }) => {
  m.box(SAGE_PAINT, [l - 1.6, h - 5, w - 1.8], [0, 3, -0.4], { r: 0.5 });
  m.box(OAK, [l - 2.6, 3.4, w - 3], [0, 0, 0], { r: 0.4 });
  m.box(SAGE_PAINT, [l, 1.6, w], [0, h - 1.6, 0], { r: 0.6, seg: 2 });
  m.box(SAGE_PAINT, [l - 1, 1.4, w - 0.9], [0, h - 2.9, 0], { r: 0.5 });
  const door = (l - 3) / 2;
  for (const x of [-1, 1]) {
    panel(m, SAGE_PAINT, [door - 0.3, h - 22.4], [x * (door / 2 + 0.1), 17.8, w / 2 - 1]);
    m.box(BRASS, [0.7, 8, 0.8], [x * 1.9, h * 0.52, w / 2 - 0.4], { r: 0.3 });
  }
  m.box(shade(SAGE_PAINT, 0.55), [l - 3, 0.5, 0.6], [0, 17, w / 2 - 1.4]);
  panel(m, SAGE_PAINT, [l - 3, 12.6], [0, 4.2, w / 2 - 1]);
  for (const x of [-1, 1]) {
    knob(m, BRASS, [x * l * 0.22, 10.6, w / 2 - 0.9], 0.9);
  }
};

const SPINES = [RUST, TEAL, CREAM, NAVY, MUSTARD, OAT, BLUSH, shade(TEAL, 0.7), shade(OAT, 0.85), shade(RUST, 0.75)];

const bookshelf: Draw = (m, { l, h, w }) => {
  carcass(m, OAK, { l, h, w, board: 1.2 });
  const shelves = 5;
  const tall = (h - 1.2) / shelves;
  for (let shelf = 1; shelf < shelves; shelf += 1) {
    m.box(OAK, [l - 2, 1, w - 0.9], [0, shelf * tall, 0], { r: 0.2 });
  }
  // The books nobody had a box left for.
  const rows: [number, number, number][] = [[0, 0.1, 0.9], [1, 0, 0.62], [2, 0.36, 1], [3, 0, 0.45], [4, 0.2, 0.7]];
  rows.forEach(([shelf, from, to], row) => {
    const inner = l - 3;
    let x = -inner / 2 + inner * from;
    for (let i = 0; x < -inner / 2 + inner * to - 1.4; i += 1) {
      const dice = (i * 7 + row * 5) % 11;
      const [thick, high] = [1.1 + (dice % 4) * 0.32, tall * (0.6 + (dice % 5) * 0.065)];
      m.box(SPINES[(i * 3 + row * 2) % SPINES.length], [thick, high, w * 0.66], [x + thick / 2, shelf * tall + 1.1, 0.2], { r: 0.12 });
      x += thick + 0.06;
    }
  });
};

const filingCabinet: Draw = (m, { l, h, w }) => {
  m.box(OLIVE_PAINT, [l, h, w - 0.8], [0, 0, -0.4], { r: 0.5 });
  const [rows, tall] = [4, (h - 2.6) / 4];
  for (let row = 0; row < rows; row += 1) {
    const y = 1.4 + tall * row;
    m.box(shade(OLIVE_PAINT, 0.5), [l - 1, tall - 0.1, 0.3], [0, y, w / 2 - 0.9]);
    m.box(shade(OLIVE_PAINT, 1.06), [l - 1.6, tall - 0.8, 0.9], [0, y + 0.35, w / 2 - 0.8], { r: 0.35 });
    m.box(CHROME, [4.6, 1.1, 0.8], [0, y + tall * 0.52, w / 2 - 0.4], { r: 0.35 });
    m.box(STEEL, [3.6, 2.2, 0.3], [0, y + tall * 0.72, w / 2 - 0.35], { r: 0.1 });
    m.box(CREAM, [2.9, 1.5, 0.34], [0, y + tall * 0.72 + 0.35, w / 2 - 0.3]);
  }
};

const toolChest: Draw = (m, { l, h, w }) => {
  const RED: Finish = { color: '#C5362B', rough: 0.3, metal: 0, grain: 0 };
  m.box(RED, [l - 3.6, h - 5.6, w - 1.4], [0, 4.6, -0.3], { r: 0.6 });
  m.box(LACQUER, [l - 3, 1.2, w], [0, h - 1.2, 0], { r: 0.5 });
  const rows = [6.4, 6.4, 4.4, 4.4, 3.4, 3.4];
  let y = 5.4;
  const scale = (h - 7.6) / rows.reduce((sum, value) => sum + value, 0);
  for (const row of rows) {
    const tall = row * scale;
    m.box(shade(RED, 1.05), [l - 5.6, tall - 0.5, 0.9], [0, y, w / 2 - 1.3], { r: 0.25 });
    m.box(CHROME, [l - 8, 0.7, 0.7], [0, y + tall - 1.5, w / 2 - 0.6], { r: 0.3 });
    y += tall;
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      m.cylinder(PLASTIC, [2.1, 1.6], [x * (l / 2 - 5), 0, z * (w / 2 - 3.4)], { axis: 'x', sides: 16, round: 0.4 });
      m.box(IRON, [2.6, 1.4, 3], [x * (l / 2 - 5), 3.6, z * (w / 2 - 3.4)], { r: 0.2 });
    }
    m.tube(CHROME, [[x * (l / 2 - 2), h - 8, -4], [x * (l / 2 - 0.5), h - 8, -4], [x * (l / 2 - 0.5), h - 8, 4], [x * (l / 2 - 2), h - 8, 4]], 0.5, { sides: 7 });
  }
};

export const STORAGE: Record<string, Draw> = {
  coffee_table: coffeeTable, side_table: sideTable, dining_table: diningTable, desk, tv_stand: tvStand, dresser, nightstand, wardrobe,
  bookshelf, filing_cabinet: filingCabinet, tool_chest: toolChest,
};

