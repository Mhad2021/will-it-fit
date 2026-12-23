// The cab: a short, friendly cab-over in hazard orange with a warm white belt, round headlights, tall mirrors and a
// visor. Its middle is at z = 0, its back wall at x = 0 and its floor at y = 0; the front of the truck is toward +x.

import { printed } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import {
  CHROME, GLASS_DARK, GREY_PLASTIC, IRON, LACQUER, ORANGE_PAINT, PLASTIC, print, RUBBER, shade, WHITE_PAINT,
} from '../palette.ts';
import { Model } from '../models/kit.ts';
import { bend, curve, plate, warp } from '../models/solids.ts';
import type { Pair, Triple } from '../models/solids.ts';
import { rounded } from '../models/storage.ts';

export const CAB = { length: 66, height: 76, width: 80, floor: 21 };

const AMBER: Finish = { color: '#FFA63A', rough: 0.2, metal: 0, grain: 0 };
const LAMP: Finish = { color: '#FFF6DC', rough: 0.06, metal: 0, grain: 0 };
const { length: L, height: H, width: W } = CAB;

// The middle of the front wheel, from the cab's own origin.
export const FRONT_AXLE = 35;
const ARCH = 20.5;
const AXLE_Y = 16 - CAB.floor;

const arch = (r: number, from = 0, to = Math.PI, steps = 14): Pair[] => Array.from({ length: steps + 1 }, (_, i): Pair => {
  const turn = from + ((to - from) * i) / steps;
  return [FRONT_AXLE + Math.cos(turn) * r, AXLE_Y + Math.sin(turn) * r];
});

// The outline of the cab from the side, the front to the right, with the wheel cut out of it.
function profile(): Pair[] {
  const low = Math.asin(-AXLE_Y / ARCH);
  const front: Triple[] = [[L - 1, 2, 0], [L + 0.4, 14, 0], [L + 0.6, 26, 0], [L - 0.4, 35, 0]];
  const crown: Triple[] = [[L - 12.4, H - 7, 0], [L - 15.6, H - 2.4, 0], [L - 22, H - 0.4, 0], [L - 40, H, 0]];
  return [
    ...arch(ARCH, Math.PI - low, low).reverse().slice(0, 0),
    [0, 0], ...arch(ARCH, Math.PI - low, low),
    [L - 4, 0], ...curve(front, 8).map(([x, y]): Pair => [x, y]), ...curve(crown, 10).map(([x, y]): Pair => [x, y]),
    [4, H - 0.4], [0.8, H - 2.2], [0, H - 5],
  ];
}

// The side window follows the pillar in front and has round corners.
const WINDOW: Triple[] = [[L - 6.4, 37, 0], [L - 13.6, 58, 0], [L - 18, H - 11, 0], [L - 26, H - 10.4, 0], [17, H - 10.4, 0], [14.4, H - 13, 0], [14.4, 39.6, 0], [16.6, 37, 0]];

function sides(m: Model): void {
  const pane = (grow: number): Pair[] => {
    const [cx, cy] = [L * 0.52, 51];
    return bend([...WINDOW, WINDOW[0], WINDOW[1]], 3.4, 4).slice(1, -1).map(([x, y]): Pair => [x + Math.sign(x - cx) * grow, y + Math.sign(y - cy) * grow]);
  };
  for (const side of [-1, 1]) {
    const face = side * (W / 2);
    m.plate(RUBBER, pane(1.1), [0, 0, face - side * 0.1], { depth: 0.8 });
    m.plate(GLASS_DARK, pane(0), [0, 0, face + side * 0.16], { depth: 0.7, bevel: 0.2 });
    m.box(RUBBER, [0.9, 27, 0.9], [L * 0.62, 37.6, face + side * 0.2], {});
    // The door: its seams, the handle, the step under it and the sign on it.
    m.tube(shade(ORANGE_PAINT, 0.5), bend([[11.6, H - 9, face], [11.6, 6, face], [15, 3, face]], 3), 0.3, { sides: 5 });
    m.tube(shade(ORANGE_PAINT, 0.5), [[L - 10.6, 3 + ARCH * 0.35, face], [L - 8.4, 24, face], [L - 5.4, 35.4, face]], 0.3, { smooth: 8, sides: 5 });
    m.box(LACQUER, [6, 1.9, 0.6], [17, 30.6, face + side * 0.1], { r: 0.5 });
    m.box(CHROME, [5.2, 1, 1], [17, 31.1, face + side * 0.7], { r: 0.4 });
    m.box(PLASTIC, [13, 1.8, 7], [6.6, -7, face - side * 2.6], { r: 0.5 });
    m.box(PLASTIC, [12, 9, 1], [6.6, -7, face - side * 6], { r: 0.3 });
    // The belt, warm white, that the stripe of the box runs into.
    m.box(WHITE_PAINT, [L - 1.8, 5.2, 0.7], [L / 2 - 0.4, 20.6, face], { r: 0.3 });
    m.label(ORANGE_PAINT, printed('dot'), [L * 0.52, 31.4, face + side * 0.12], { size: [19, 9.5], facing: side > 0 ? 'front' : 'back' });
    // The lip of the wheel arch.
    m.tube(PLASTIC, arch(ARCH + 0.4, Math.PI - 0.17, 0.17, 18).map(([x, y]): Triple => [x, y, face - side * 0.2]), 1.35, { sides: 7 });
    mirror(m, side);
  }
}

function mirror(m: Model, side: number): void {
  const out = side * (W / 2 + 8.4);
  const at = L - 5;
  m.tube(PLASTIC, bend([[at - 4, 60, side * (W / 2 - 1)], [at, 62, out], [at, 33, out], [at - 1.6, 31, side * (W / 2 - 1)]], 3), 0.65, { sides: 7 });
  m.box(PLASTIC, [2.6, 15, 7.4], [at, 44.6, out], { r: 1.2, seg: 2 });
  m.box({ color: '#CFE2EE', rough: 0.05, metal: 0.6, grain: 0 }, [0.4, 13, 5.8], [at - 1.3, 45.6, out], { r: 0.2 });
  m.box(PLASTIC, [2.4, 5.6, 6.4], [at, 37.4, out], { r: 1, seg: 2 });
  m.box({ color: '#CFE2EE', rough: 0.05, metal: 0.6, grain: 0 }, [0.4, 4.4, 5], [at - 1.2, 38, out], { r: 0.2 });
}

function face(m: Model): void {
  // The windshield lies on the slope between the belt and the crown.
  const [low, high]: Pair[] = [[L - 0.2, 37.4], [L - 12, H - 8.6]];
  const slope = (Math.atan2(high[1] - low[1], high[0] - low[0]) * 180) / Math.PI - 90;
  const tall = Math.hypot(high[0] - low[0], high[1] - low[1]);
  m.within([(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, 0], [0, 0, slope], () => m.within([0, 0, 0], [0, 90, 0], () => {
    const outline = rounded(W - 9, tall, 4.4, 5);
    m.plate(RUBBER, outline.map(([x, y]): Pair => [x * 1.02, y * 1.04]), [0, 0, 0.2], { depth: 0.8 });
    m.plate(GLASS_DARK, outline, [0, 0, 0.5], { depth: 0.8, bevel: 0.25 });
    for (const x of [-1, 1]) {
      m.rod(PLASTIC, [[x * 5, -tall / 2 - 1, 1], [x * 5 + 17, -tall / 2 + 4.6, 1.3]], 0.32, { sides: 5 });
      m.rod(RUBBER, [[x * 5 + 6, -tall / 2 + 2, 1.3], [x * 5 + 26, -tall / 2 + 7.4, 1.3]], 0.36, { sides: 5 });
    }
  }));
  // The belt goes on around the front, over the grille and between the lamps.
  m.box(WHITE_PAINT, [0.9, 5.2, W - 9], [L + 0.5, 20.6, 0], { r: 0.3 });
  m.box(LACQUER, [1.2, 11, 38], [L + 0.1, 8.2, 0], { r: 0.5 });
  for (let i = 0; i < 4; i += 1) {
    m.box(CHROME, [0.9, 1, 36], [L + 0.7, 9.4 + i * 2.5, 0], { r: 0.35 });
  }
  m.box(CHROME, [0.8, 3, 3], [L + 1.1, 27.4, 0], { r: 1.2, seg: 2, turn: [45, 0, 0] });
  for (const side of [-1, 1]) {
    m.within([L - 0.4, 14, side * 28.4], [0, 0, -90], () => {
      m.turned(CHROME, [[6.2, 0], [6.4, 1.2], [5.6, 1.9], [5, 1.4]], [0, 0, 0], { sides: 28 });
      m.turned(LAMP, [[5.3, 1.1], [3.4, 2.2], [0, 2.7]], [0, 0, 0], { sides: 26 });
    });
    m.box(AMBER, [1.4, 3, 6.4], [L - 0.2, 27.8, side * 30.4], { r: 0.6, seg: 2 });
  }
  // The bumper, the plate, the fog lamps and the step.
  m.box(shade(WHITE_PAINT, 0.98), [8, 10.6, W + 1.4], [L - 0.8, -8.4, 0], { r: 2.4, seg: 2 });
  m.box(PLASTIC, [1, 4.4, 30], [L + 3, -5.2, 0], { r: 0.4 });
  for (const side of [-1, 1]) {
    m.cylinder(LAMP, [2.1, 0.8], [L + 3.2, -4.8, side * 26], { axis: 'x', sides: 16, round: 0.3 });
  }
  m.within([L + 3.66, -3, 0], [0, 90, 0], () => m.label(print('#FFFFFF', 0.4), printed('plate'), [0, 0, 0], { size: [12, 6] }));
}

function roof(m: Model): void {
  // The visor over the glass and three lamps on the crown.
  const visor = warp(plate(rounded(W - 13, 6.4, 2, 4), 0.8, { bevel: 0.3 }), ([x, y, z]) => [x, y - (x / (W / 2)) ** 2 * 1.8, z - y * 0.12]);
  m.within([L - 9.8, H - 6.4, 0], [0, 90, 0], () => m.within([0, 0, 0], [-34, 0, 0], () => m.add(shade(ORANGE_PAINT, 0.72), visor)));
  for (const z of [-20, 0, 20]) {
    m.box(AMBER, [3.4, 1.7, 5], [L - 22, H - 0.6, z], { r: 0.7, seg: 2 });
  }
}

export function cabModel(): Model {
  const m = new Model();
  m.plate(ORANGE_PAINT, profile(), [0, 0, 0], { depth: W, bevel: 3.6 });
  // What shows under and behind it: the dark well around the wheel, the frame, the hoses to the box.
  m.box(PLASTIC, [ARCH * 2 + 1, 18, W - 18], [FRONT_AXLE, -2, 0], { r: 1 });
  m.box(IRON, [L + 4, 5, 26], [L / 2 - 6, -4.6, 0], { r: 0.5 });
  m.box(shade(GREY_PLASTIC, 0.5), [3, 40, 46], [-1, 6, 0], { r: 1 });
  sides(m);
  face(m);
  roof(m);
  return m;
}

// The deflector on the roof that leads the wind up to the box. It is drawn a unit high and stretched to the box.
export function deflectorModel(): Model {
  const m = new Model();
  const outline: Pair[] = [
    [0, 0], [40, 0], ...curve([[40, 0.02, 0], [34, 0.3, 0], [24, 0.66, 0], [11, 0.92, 0], [0, 1, 0]], 12).map(([x, y]): Pair => [x, y * 24]),
  ];
  const shell = warp(plate(outline, 66, { bevel: 2.4 }), ([x, y, z]) => [x, y, z * (1 - 0.22 * (x / 40) ** 2)]);
  m.add(ORANGE_PAINT, shell);
  for (const z of [-1, 1]) {
    m.add(WHITE_PAINT, warp(plate([[2, 7.5], [31, 7.5], [26, 12], [2, 12]], 0.6), ([x, y, t]) => [x, y, (33.05 + t) * z * (1 - 0.22 * (x / 40) ** 2)]));
  }
  return m;
}

