// What has wheels and what goes on the water: the bicycle, the motorcycle, the kayak and the surfboard.

import type { Finish } from '../palette.ts';
import {
  ALUMINIUM, BRASS, CHROME, CREAM, DARK_WOOD, GREY_PLASTIC, IRON, LACQUER, ORANGE_PAINT, paintOf, PLASTIC, print, RUBBER, shade, STEEL, TEAL,
  YELLOW_PAINT,
} from '../palette.ts';
import { printed } from '../labelSheet.ts';
import type { Model } from './kit.ts';
import { bend, cylinder, curve, roundedBox, tube, turned, warp } from './solids.ts';
import type { Pair, Triple } from './solids.ts';
import type { Draw } from './types.ts';

const circle = (r: number, count: number, [x, y, z]: Triple): Triple[] => Array.from({ length: count }, (_, i): Triple => {
  const turn = (i / count) * Math.PI * 2;
  return [x + Math.cos(turn) * r, y + Math.sin(turn) * r, z];
});

// A wire wheel facing z, its hub at `at`.
function wireWheel(m: Model, at: Triple, r: number, { tire, rim, spokes, wide }: { tire: Finish; rim: Finish; spokes: number; wide: number }): void {
  const [x, y, z] = at;
  m.tube(tire, circle(r - wide, 36, at), wide, { closed: true, sides: 8 });
  m.tube(rim, circle(r - wide * 2.1, 36, at), wide * 0.62, { closed: true, sides: 6 });
  m.cylinder(rim, [wide * 1.15, 2.6], [x, y - wide * 1.15, z], { axis: 'z', sides: 12, round: 0.2 });
  for (let i = 0; i < spokes; i += 1) {
    const [turn, side] = [(i / spokes) * Math.PI * 2, i % 2 ? 1 : -1];
    const hub = turn + side * 0.5;
    m.rod(CHROME, [[x + Math.cos(hub) * wide, y + Math.sin(hub) * wide, z + side * 1], [x + Math.cos(turn) * (r - wide * 2.2), y + Math.sin(turn) * (r - wide * 2.2), z]], 0.09, { sides: 4 });
  }
}

const bicycle: Draw = (m, { l, h, w }) => {
  const r = 14;
  const [back, front] = [-l / 2 + r, l / 2 - r];
  const frame = paintOf('#2B7F83', 0.3);
  const wheel = { tire: shade(CREAM, 0.86), rim: ALUMINIUM, spokes: 22, wide: 0.85 };
  wireWheel(m, [back, r, 0], r, wheel);
  wireWheel(m, [front, r, 0], r, wheel);
  const [crank, seat, head, neck]: Triple[] = [[back + 17, 11, 0], [back + 12, h * 0.66, 0], [front - 6.4, h * 0.73, 0], [front - 5, h * 0.6, 0]];
  const bar = (from: Triple, to: Triple, thick = 0.62) => m.rod(frame, [from, to], thick, { sides: 9 });
  bar(crank, seat, 0.68);
  bar(seat, head);
  bar(crank, neck, 0.75);
  bar(head, neck, 0.85);
  for (const z of [-1.5, 1.5]) {
    bar([crank[0], crank[1], z * 0.5], [back, r, z], 0.42);
    bar([seat[0] + 0.4, seat[1] - 1.6, z * 0.4], [back, r, z], 0.38);
    m.tube(frame, [[neck[0] + 0.2, neck[1] - 0.4, z * 0.7], [neck[0] + 2, neck[1] - 6, z], [front, r, z]], 0.46, { smooth: 7, sides: 8 });
  }
  // The saddle, the bars turned with the wheel, the chain ring and its pedals.
  m.rod(CHROME, [[seat[0] - 0.2, seat[1] - 1, 0], [seat[0] - 1.6, seat[1] + 5.4, 0]], 0.42, { sides: 8 });
  const saddle = warp(roundedBox([10.6, 2, 6], { r: 0.95, seg: 2, cell: 2 }), ([x, y, z]) => [x, y - (x / 9) ** 2 * 0.8 * Math.sign(-x), z * (x > 0 ? 1 - (x / 5.3) * 0.68 : 1)]);
  m.add({ ...DARK_WOOD, color: '#7A4526', grain: 0 }, { ...saddle, height: 2 }, [seat[0] - 1.4, seat[1] + 4.8, 0]);
  m.rod(CHROME, [head, [head[0] - 1, h - 3.4, 0]], 0.5, { sides: 8 });
  const bars = curve([[head[0] - 5.4, h - 5.2, -w / 2 + 0.7], [head[0] - 0.8, h - 1.4, -w / 2 + 2.4], [head[0] - 0.4, h - 2.8, 0], [head[0] - 0.8, h - 1.4, w / 2 - 2.4], [head[0] - 5.4, h - 5.2, w / 2 - 0.7]], 22);
  m.tube(CHROME, bars, 0.45, { sides: 8 });
  for (const z of [-1, 1]) {
    m.rod({ ...DARK_WOOD, color: '#7A4526', grain: 0 }, [[head[0] - 6, h - 5.6, z * (w / 2 - 0.68)], [head[0] - 2.4, h - 3.2, z * (w / 2 - 1.3)]], 0.68, { sides: 9 });
    m.rod(CHROME, [[crank[0], crank[1], z * 1.6], [crank[0] + z * 3.6, crank[1] - z * 4.2, z * 1.9]], 0.4, { sides: 7 });
    m.box(PLASTIC, [3, 0.9, 2.4], [crank[0] + z * 3.6, crank[1] - z * 4.2 - 0.45, z * 3.2], { r: 0.3 });
  }
  m.cylinder(CHROME, [3.4, 0.35], [crank[0], crank[1] - 3.4, 1.3], { axis: 'z', sides: 24 });
  m.cylinder(CHROME, [1.5, 0.5], [back, r - 1.5, 1.3], { axis: 'z', sides: 14 });
  m.rod(IRON, [[crank[0], crank[1] + 3.3, 1.3], [back, r + 1.5, 1.3]], 0.16, { sides: 5 });
  m.rod(IRON, [[crank[0], crank[1] - 3.3, 1.3], [back, r - 1.5, 1.3]], 0.16, { sides: 5 });
  const guard = (x: number, from: number, to: number) => m.tube(frame, Array.from({ length: 12 }, (_, i): Triple => {
    const turn = from + ((to - from) * i) / 11;
    return [x + Math.cos(turn) * (r + 0.1), r + Math.sin(turn) * (r + 0.1), 0];
  }), 0.55, { sides: 6 });
  guard(back, Math.PI * 0.42, Math.PI * 1.02);
  guard(front, Math.PI * 0.2, Math.PI * 0.72);
};

function motorWheel(m: Model, x: number, r: number, wide: number): void {
  m.within([x, r, 0], [90, 0, 0], () => {
    m.turned(RUBBER, [[r * 0.66, -wide], [r * 0.9, -wide], [r, -wide * 0.4], [r, wide * 0.4], [r * 0.9, wide], [r * 0.66, wide]], [0, 0, 0], { sides: 32 });
    m.turned(STEEL, [[r * 0.6, -wide * 0.7], [r * 0.7, -wide * 0.7], [r * 0.7, wide * 0.7], [r * 0.6, wide * 0.7], [r * 0.6, -wide * 0.7]], [0, 0, 0], { sides: 28 });
    m.add(STEEL, cylinder(r * 0.18, wide * 1.8, { sides: 14, round: 0.2 }), [0, -wide * 0.9, 0]);
    m.add(IRON, cylinder(r * 0.42, 0.3, { sides: 22 }), [0, wide * 0.8, 0]);
  });
  for (let i = 0; i < 18; i += 1) {
    const turn = (i / 18) * Math.PI * 2;
    m.rod(CHROME, [[x + Math.cos(turn) * 1.6, r + Math.sin(turn) * 1.6, i % 2 ? 1 : -1], [x + Math.cos(turn + 0.2) * r * 0.64, r + Math.sin(turn + 0.2) * r * 0.64, 0]], 0.13, { sides: 4 });
  }
}

// The headlight, the clocks and the bars, around the top of the forks.
function steering(m: Model, neck: Triple, { h, w }: { h: number; w: number }): void {
  m.within([neck[0] + 5, h * 0.8, 0], [0, 0, -90], () => {
    m.turned(LACQUER, [[0, -4.4], [2.4, -3.8], [3.9, -1.4], [4.1, 0.6]], [0, 0, 0], { sides: 22 });
    m.turned(CHROME, [[4.1, 0.4], [4.4, 0.6], [4.4, 1.3], [3.9, 1.5]], [0, 0, 0], { sides: 22 });
    m.turned({ color: '#FFF3D0', rough: 0.08, metal: 0, grain: 0 }, [[4, 1.2], [2.4, 2], [0, 2.3]], [0, 0, 0], { sides: 22 });
  });
  const bars = curve([[neck[0] - 5, h - 3, -w / 2], [neck[0] + 0.4, h - 1.2, -w / 2 + 8], [neck[0] + 2, h - 3.6, -3], [neck[0] + 2, h - 3.6, 3], [neck[0] + 0.4, h - 1.2, w / 2 - 8], [neck[0] - 5, h - 3, w / 2]], 24);
  m.tube(CHROME, bars, 0.6, { sides: 8 });
  for (const z of [-1, 1]) {
    m.rod(RUBBER, [[neck[0] - 5, h - 3, z * w / 2], [neck[0] - 1.6, h - 1.9, z * (w / 2 - 5)]], 0.95, { sides: 10 });
    m.cylinder(LACQUER, [1.7, 1.2], [neck[0] + 2, h - 2.8, z * 2.4], { sides: 14, round: 0.3 });
    m.rod(CHROME, [[neck[0] - 1, h - 1.8, z * (w / 2 - 6)], [neck[0] - 2, h - 0.8, z * (w / 2 - 5)]], 0.3, { sides: 6 });
  }
}

const motorcycle: Draw = (m, { l, h, w }) => {
  const r = 12.6;
  const [back, front] = [-l / 2 + r, l / 2 - r];
  const paint = paintOf('#C5362B', 0.18);
  motorWheel(m, back, r, 2.6);
  motorWheel(m, front, r, 2.2);
  // The frame and the engine: a crankcase, two finned cylinders, the pipes sweeping back.
  const [neck, seat]: Triple[] = [[front - 11.4, h * 0.76, 0], [back + 5, h * 0.62, 0]];
  for (const z of [-3, 3]) {
    m.tube(LACQUER, bend([neck, [neck[0] - 7, 9.6, z], [back + 17, 8.8, z], [back + 13, h * 0.58, z], [neck[0] - 3, h * 0.68, z * 0.4]], 4), 0.8, { sides: 8 });
    m.rod(LACQUER, [[back + 14, 11, z], [back, r, z]], 0.9, { sides: 8 });
    m.rod(CHROME, [[back + 0.4, r + 1, z * 1.15], [seat[0] + 2, seat[1] - 1, z * 1.1]], 1.15, { sides: 10 });
    m.rod(CHROME, [[front, r, z], [neck[0] + 1, h * 0.86, z]], 0.95, { sides: 10 });
    m.box(LACQUER, [2.6, 5, 2.4], [front - 5.8, r + 8, z], { r: 0.5, turn: [0, 0, 24] });
  }
  m.box(STEEL, [17, 8.4, 9.4], [-1.4, 8.6, 0], { r: 2.4, seg: 2 });
  m.cylinder(CHROME, [4, 10.6], [-5, 9, 0], { axis: 'z', sides: 22, round: 0.5 });
  m.cylinder(CHROME, [3, 10.4], [3.6, 9.4, 0], { axis: 'z', sides: 20, round: 0.5 });
  for (const [x, lean] of [[-4.4, 9], [3.4, -13]]) {
    m.within([x, 15.6, 0], [0, 0, lean], () => {
      for (let i = 0; i < 6; i += 1) {
        m.box(i % 2 ? IRON : ALUMINIUM, [i % 2 ? 5.4 : 7, 1.25, i % 2 ? 6 : 8], [0, i * 1.25, 0], { r: 0.4 });
      }
      m.box(ALUMINIUM, [6.4, 1.8, 7], [0, 7.4, 0], { r: 0.7 });
    });
  }
  m.tube(CHROME, [[7, 21, 4], [10.6, 17, 5.4], [8.4, 9, 6], [-2, 6.6, 6.4], [back + 12, 7, 6.8]], 1.15, { smooth: 20, sides: 10 });
  m.rod(CHROME, [[back + 13, 7, 6.8], [back - 6, 9.6, 7.2]], 1.6, { end: 2.1, sides: 14 });
  // The tank, drawn out toward the seat, with its stripe; the seat with its stitched hump; the guards.
  const tank = warp(roundedBox([24, 9.6, 11.4], { r: 4.2, seg: 3, cell: 4 }), ([x, y, z]) => {
    const share = (x + 12) / 24;
    return [x, y * (0.72 + 0.32 * share) + share * 1.3, z * (0.6 + 0.42 * Math.sin(Math.min(1, share * 1.25) * Math.PI * 0.62))];
  });
  m.add(paint, { ...tank, height: 9.6 }, [neck[0] - 12.4, h * 0.61, 0]);
  m.box(CREAM, [17, 0.4, 2.2], [neck[0] - 11, h * 0.855, 0], { r: 0.2, turn: [0, 0, 4.6] });
  m.cylinder(CHROME, [1.4, 0.7], [neck[0] - 7, h * 0.862, 0], { sides: 16, round: 0.2 });
  const saddle = warp(roundedBox([28, 4.4, 9.4], { r: 2, seg: 2, cell: 3 }), ([x, y, z]) => [x, y + (x < -4 ? ((-x - 4) / 10) ** 2 * 1.7 : 0), z * (1 - 0.24 * Math.max(0, x / 14))]);
  m.add({ ...DARK_WOOD, color: '#5B3423', grain: 0, rough: 0.6 }, { ...saddle, height: 4.4 }, [back + 11.6, h * 0.615, 0]);
  const guard = (x: number, reach: number, [from, to]: Pair, wide: number) => {
    const arc = Array.from({ length: 12 }, (_, i): Triple => {
      const turn = from + ((to - from) * i) / 11;
      return [x + Math.cos(turn) * reach, r + Math.sin(turn) * reach, 0];
    });
    const strip = tube(arc, 1, { sides: 10 });
    m.add(paint, warp({ ...strip, height: 0 }, ([a, b, c]) => [a, b, c * wide]));
  };
  guard(back, r + 1.6, [Math.PI * 0.24, Math.PI * 0.86], 3.4);
  guard(front, r + 1.2, [Math.PI * 0.18, Math.PI * 0.78], 3);
  m.ball(PLASTIC, [1.8, 1.8, 1.8], [back - 9.4, r + 9.6, 0], { sides: 12 });
  m.ball({ color: '#D7362B', rough: 0.2, metal: 0, grain: 0 }, [1.4, 1.5, 1.7], [back - 10.4, r + 9.9, 0], { sides: 12 });
  steering(m, neck, { h, w });
  m.rod(IRON, [[-2, 7, -5], [-6, 0.4, -10]], 0.6, { sides: 7 });
};

const kayak: Draw = (m, { l, h, w }) => {
  const hull = (finish: Finish, [from, to]: Pair) => {
    const body = warp(roundedBox([l, to - from, w], { r: 0, cell: 3.4 }), ([x, y, z]) => {
      const t = Math.min(1, Math.abs(x) / (l / 2));
      const beam = (1 - t ** 2.6) ** 0.8;
      const height = y + (to - from) / 2 + from;
      const belly = height < 0.5 ? 0.42 + 1.16 * height : 1 - 0.5 * (height - 0.5);
      const across = z / (w / 2);
      const deck = height > 0.5 ? (1 - across * across) * (height - 0.5) * 0.24 : 0;
      // Both ends sweep up and close to a point.
      const [rocker, close] = [t ** 4 * 0.62, 1 - t ** 5 * 0.62];
      return [x, (height * close + rocker + deck) * h * 0.8, across * (w / 2) * Math.max(0.03, beam) * belly];
    });
    m.add(finish, { ...body, height: 0 });
  };
  hull(YELLOW_PAINT, [0, 0.5]);
  hull(ORANGE_PAINT, [0.5, 1]);
  // The cockpit: a dark well with a rim and a seat in it.
  const rim = Array.from({ length: 30 }, (_, i): Triple => {
    const turn = (i / 30) * Math.PI * 2;
    return [Math.cos(turn) * 16 - 3, h * 0.915 - Math.abs(Math.sin(turn)) * 0.8, Math.sin(turn) * 8.2 * (1 - 0.12 * Math.cos(turn))];
  });
  m.add(shade(LACQUER, 0.6), warp(turned([[1, 0], [0, 0.01]], 30), ([x, y, z]) => {
    const across = z * 8.2 * (1 - 0.12 * x);
    return [x * 16 - 3, h * 0.915 + y - Math.abs(z) * 0.8, across];
  }));
  m.tube(PLASTIC, rim, 0.85, { closed: true, sides: 8 });
  m.pad(TEAL, [3.6, 4.6, 11], [-14.6, h * 0.68, 0], { r: 1.6, puff: 0.8, turn: [0, 0, 14] });
  for (const x of [-1, 1]) {
    m.cylinder(PLASTIC, [5, 0.9], [x * l * 0.32, h * (x > 0 ? 0.87 : 0.87), 0], { sides: 24, round: 0.35 });
    m.tube(PLASTIC, bend([[x * (l / 2 - 1.8), h * 0.86, 0], [x * (l / 2 - 4), h * 0.99, 0], [x * (l / 2 - 7), h * 0.86, 0]], 1.4), 0.4, { sides: 6 });
    for (const z of [-1, 1]) {
      m.rod(RUBBER, [[x * l * 0.17 + x * 2, h * 0.87, z * 6], [x * l * 0.245, h * 0.885, z * -5]], 0.24, { sides: 5 });
    }
  }
};

// A long bag standing on its rail, padded and shiny, with the board's nose at one end.
const surfboard: Draw = (m, { l, h, w }) => {
  const half = Array.from({ length: 23 }, (_, i): Pair => {
    const t = i / 22;
    return [(t - 0.5) * l, h / 2 + (h / 2) * Math.max(0, 1 - Math.abs(2 * t - 0.94) ** 2.9) ** 0.62];
  });
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, y]): Pair => [x, h - y])];
  const foil: Finish = { color: '#D5DADD', rough: 0.42, metal: 0.3, grain: 0 };
  m.plate(foil, outline, [0, 0, 0], { depth: w - 0.5, bevel: 1.9 });
  m.plate(PLASTIC, outline.map(([x, y]): Pair => [x * 1.002, (y - h / 2) * 1.004 + h / 2]), [0, 0, 0], { depth: 0.6 });
  for (const [from, finish] of [[-0.31, ORANGE_PAINT], [-0.255, paintOf('#EDB73A')], [-0.2, TEAL]] as [number, Finish][]) {
    const tall = 2 * (outline[Math.round((from + 0.5) * 22)][1] - h / 2) - 2.6;
    m.box(finish, [2.9, tall, w - 0.16], [l * from, (h - tall) / 2, 0], { r: 0.4 });
  }
  m.box(GREY_PLASTIC, [16, 5.6, w - 0.1], [l * 0.12, h * 0.34, 0], { r: 0.6 });
  m.label(print('#FFFFFF', 0.4), printed('fragile', [0, 0, 0.33, 1]), [l * 0.12, h * 0.34 + 2.8, w / 2 + 0.02], { size: [13, 3.1] });
  m.tube(PLASTIC, bend([[-6, h * 0.62, w / 2 - 0.5], [-3, h * 0.84, w / 2 - 0.4], [9, h * 0.84, w / 2 - 0.4], [12, h * 0.62, w / 2 - 0.5]], 3), 0.42, { sides: 6 });
  m.box(BRASS, [1.4, 0.8, 0.9], [l * 0.44, h * 0.5 - 0.4, 0], { r: 0.2 });
};

export const WHEELS: Record<string, Draw> = { bicycle, motorcycle, kayak, surfboard };
