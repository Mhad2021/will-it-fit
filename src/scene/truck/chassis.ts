// What the box stands on: two rails, the wheels, the tank and the guards at its sides, the flaps, lamps and step at the
// rear. Drawn for the 15 ft truck, in the scene's own place: the box begins at x = 0 and runs back toward -x.

import { printed } from '../labelSheet.ts';
import type { Finish } from '../palette.ts';
import { ALUMINIUM, CHROME, IRON, LACQUER, ORANGE_PAINT, PLASTIC, print, RED_PAINT, RUBBER, shade, STEEL, WHITE_PAINT } from '../palette.ts';
import { Model } from '../models/kit.ts';
import { AXLE, DECK, DRAWN } from './stretch.ts';

export const WHEEL = 16;
const { length: L, width: W } = DRAWN;
const REAR = -L * AXLE;
const AMBER: Finish = { color: '#FFA63A', rough: 0.2, metal: 0, grain: 0 };

// One wheel facing z, around its own middle: a tire with grooves, a white rim with holes, a hub with its nuts.
export function wheelModel(wide: number, outside: boolean): Model {
  const m = new Model();
  const half = wide / 2;
  const [r, rim] = [WHEEL, WHEEL * 0.56];
  m.within([0, 0, 0], [90, 0, 0], () => {
    m.turned(RUBBER, [
      [rim, -half], [r * 0.86, -half - 0.3], [r * 0.95, -half * 0.86], [r, -half * 0.55], [r, -half * 0.36], [r - 0.7, -half * 0.33], [r - 0.7, -half * 0.22],
      [r, -half * 0.19], [r, half * 0.19], [r - 0.7, half * 0.22], [r - 0.7, half * 0.33], [r, half * 0.36], [r, half * 0.55], [r * 0.95, half * 0.86],
      [r * 0.86, half + 0.3], [rim, half],
    ], [0, 0, 0], { sides: 40 });
    const dish = outside ? half * 0.15 : -half * 0.6;
    m.turned(WHITE_PAINT, [[rim + 0.5, half - 0.4], [rim + 0.4, half + 0.4], [rim - 0.6, half + 0.4], [rim - 1.2, half - 1], [rim * 0.78, dish + 0.8], [rim * 0.5, dish + 1.6], [0, dish + 1.6]].reverse().map(([a, b]): [number, number] => [a, b]).reverse(), [0, 0, 0], { sides: 32 });
    m.turned(IRON, [[0, -half], [rim, -half]], [0, 0, 0], { sides: 24 });
    if (outside) {
      m.turned(ORANGE_PAINT, [[3.6, dish + 1.4], [3.6, half - 0.6], [2.8, half + 0.2], [0, half + 0.4]], [0, 0, 0], { sides: 22 });
      for (let i = 0; i < 8; i += 1) {
        const turn = (i / 8) * Math.PI * 2;
        m.cylinder(LACQUER, [1.15, 0.5], [Math.cos(turn) * rim * 0.74, dish + 0.7, Math.sin(turn) * rim * 0.74], { sides: 12 });
        m.cylinder(CHROME, [0.5, 1], [Math.cos(turn + 0.39) * 4.7, dish + 1.4, Math.sin(turn + 0.39) * 4.7], { sides: 6 });
      }
    }
  });
  return m;
}

function guards(m: Model): void {
  const from = -22;
  const to = REAR + WHEEL + 8;
  for (const z of [-1.4, -W + 1.4]) {
    for (const y of [15, 23.4]) {
      m.box(WHITE_PAINT, [from - to, 4.4, 1.3], [(from + to) / 2, y, z], { r: 0.55, seg: 2, cell: 400 });
    }
    for (const x of [from - 3, to + 3]) {
      m.box(IRON, [2, DECK - 21, 1.2], [x, 15.6, z + (z > -W / 2 ? -1 : 1)], { r: 0.3 });
    }
  }
}

function rear(m: Model): void {
  m.box(IRON, [4, 5, W - 6], [-L + 1.6, 13.4, -W / 2], { r: 0.8, cell: 400 });
  for (const z of [-20, -W + 20]) {
    m.box(IRON, [4, 14, 3], [-L + 3, 14, z], { r: 0.4 });
  }
  m.label(print('#FFFFFF', 0.3), printed('reflective', [0, 0, 1, 1]), [-L - 0.45, 15.9, -W / 2 + 20], { size: [32, 2.4], facing: 'left' });
  m.label(print('#FFFFFF', 0.3), printed('reflective', [0, 0, 1, 1]), [-L - 0.45, 15.9, -W / 2 - 20], { size: [32, 2.4], facing: 'left' });
  for (const side of [0, 1]) {
    const z = side ? -W + 9 : -9;
    m.box(LACQUER, [2.6, 6.4, 14], [-L + 0.4, DECK - 14, z], { r: 0.7, seg: 2 });
    m.box(RED_PAINT, [0.8, 4.6, 7.4], [-L - 0.9, DECK - 13.1, z + (side ? -2 : 2)], { r: 0.4 });
    m.box(shade(WHITE_PAINT, 1.04), [0.8, 4.6, 3.6], [-L - 0.9, DECK - 13.1, z + (side ? 4 : -4)], { r: 0.4 });
    // The flaps behind the rear wheels.
    m.box(RUBBER, [0.8, 19, 19], [REAR - WHEEL - 6, 4.4, side ? -W + 13 : -13], { r: 0.35 });
    m.box(ORANGE_PAINT, [0.3, 3, 15], [REAR - WHEEL - 6.5, 6.4, side ? -W + 13 : -13], { r: 0.1 });
  }
  m.label(print('#FFFFFF', 0.4), printed('plate'), [-L - 0.94, DECK - 11, -W + 26], { size: [12, 6], facing: 'left' });
}

export function chassisModel(): Model {
  const m = new Model();
  for (const z of [-W / 2 - 14, -W / 2 + 14]) {
    m.box(IRON, [L + 6, 6.6, 3], [-L / 2 - 1, DECK - 15, z], { r: 0.4, cell: 400 });
  }
  for (const x of [-24, REAR + 34, REAR - 26, -L + 8]) {
    m.box(IRON, [3, 5, 28], [x, DECK - 14.4, -W / 2], { r: 0.4 });
  }
  // The springs and the axle.
  for (const z of [-W / 2 - 22, -W / 2 + 22]) {
    for (let leaf = 0; leaf < 4; leaf += 1) {
      m.box(shade(IRON, 0.85), [44 - leaf * 8, 1, 3.4], [REAR, WHEEL + 0.6 + leaf * 1, z], { r: 0.3 });
    }
  }
  // The tank by the curb and the tool box across from it.
  m.cylinder(ALUMINIUM, [8.4, 32], [-40, DECK - 25.6, -11.4], { axis: 'x', sides: 28, round: 1.4 });
  for (const x of [-50, -30]) {
    m.cylinder(shade(STEEL, 0.6), [8.6, 1.6], [x, DECK - 25.8, -11.4], { axis: 'x', sides: 28 });
  }
  m.cylinder(LACQUER, [2.2, 1.4], [-52, DECK - 9.6, -7.4], { sides: 16, round: 0.4 });
  m.box(PLASTIC, [30, 14, 15], [-40, DECK - 24, -W + 11], { r: 1.2, seg: 2 });
  m.box(CHROME, [4, 1, 0.8], [-40, DECK - 14, -W + 3.2], { r: 0.3 });
  guards(m);
  rear(m);
  return m;
}

// The lamps that blink while the crew loads: the corners of the box, front and rear.
export function blinkerModel(): Model {
  const m = new Model();
  for (const z of [-3.4, -W + 3.4]) {
    m.box(AMBER, [0.9, 4.6, 3], [-L - 1, DECK - 13.1, z], { r: 0.4 });
  }
  return m;
}
