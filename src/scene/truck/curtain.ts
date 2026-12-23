// The curtain on the passenger's side. It is one cloth that keeps its length: pulled open from the rear it gathers at
// the pole first, and the closer its folds are pushed together the deeper they get, so the painted letters crumple the
// way they do on a real truck. The points are moved here, on the processor, so its shadow follows without a second
// shader, and only while it moves.

import { BufferAttribute, BufferGeometry, MathUtils } from 'three';
import { GRAIN } from '../palette.ts';
import type { BoxSize } from './stretch.ts';
import { DECK } from './stretch.ts';

const COLUMNS = 260;
const ROWS = 13;
// The cloth in one fold, in inches, and how much of its length is left once it is gathered.
const FOLD = 12;
const GATHERED = 0.062;
// Where the cloth hangs, out from the opening, and where its fixed end is.
const PLANE = 2.7;
const ANCHOR = 1.4;

export interface CurtainPose {
  size: BoxSize;
  // From 0, closed, to 1, gathered at the cab.
  open: number;
  // How far the hem trails the rail, in inches toward the rear.
  drag: number;
  // Seconds, for the wind.
  time: number;
  wind: number;
}

export interface CurtainShape {
  geometry: BufferGeometry;
  // Where the pole at its loose end stands, along x.
  update: (pose: CurtainPose) => number;
}

// How far along the rail each inch of cloth is. The part near the cab is still taut while the part by the pole is
// already gathered, and the front between them walks toward the cab as the pole does.
function spread(length: number, open: number): (cloth: number) => { at: number; squeeze: number } {
  const gathered = GATHERED * length;
  const edge = MathUtils.lerp(length, gathered, open);
  const taut = Math.max(0, (edge - gathered) / (1 - GATHERED));
  const soft = Math.min(34, taut, length - taut) + 0.001;
  return (cloth) => {
    // The change from taut to gathered takes a few hands' width.
    const share = MathUtils.smoothstep(cloth, taut - soft, taut + soft);
    const loose = taut + (cloth - taut) * GATHERED;
    const at = cloth <= taut ? cloth - ((cloth - taut + soft) ** 2 / (4 * soft)) * (1 - GATHERED) * (cloth > taut - soft ? 1 : 0)
      : loose - ((taut + soft - cloth) ** 2 / (4 * soft)) * (1 - GATHERED) * (cloth < taut + soft ? 1 : 0);
    return { at, squeeze: share };
  };
}

export function curtainShape(): CurtainShape {
  const geometry = new BufferGeometry();
  const count = (COLUMNS + 1) * (ROWS + 1);
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  const normal = new BufferAttribute(new Float32Array(count * 3), 3);
  const surface = new BufferAttribute(new Float32Array(count * 4), 4);
  const uv = new BufferAttribute(new Float32Array(count * 2), 2);
  const index: number[] = [];
  for (let row = 0; row <= ROWS; row += 1) {
    for (let column = 0; column <= COLUMNS; column += 1) {
      const i = row * (COLUMNS + 1) + column;
      uv.setXY(i, 1 - column / COLUMNS, row / ROWS);
      surface.setXYZW(i, 0.62, 0, 1, GRAIN.print);
      if (row < ROWS && column < COLUMNS) {
        // The columns run from the cab to the rear, so seen from the curb they go right to left.
        index.push(i, i + COLUMNS + 1, i + 1, i + 1, i + COLUMNS + 1, i + COLUMNS + 2);
      }
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('surface', surface);
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  geometry.setIndex(index);

  const update = ({ size: { length, height }, open, drag, time, wind }: CurtainPose) => {
    const place = spread(length, open);
    const folds = Math.round(length / FOLD);
    const tall = height - 2.2;
    for (let column = 0; column <= COLUMNS; column += 1) {
      const cloth = (column / COLUMNS) * length;
      const { at, squeeze } = place(cloth);
      const phase = (cloth / length) * folds * Math.PI * 2;
      const depth = (FOLD / 4) * squeeze;
      for (let row = 0; row <= ROWS; row += 1) {
        const i = row * (COLUMNS + 1) + column;
        const up = row / ROWS;
        // Loose cloth is never quite even: the folds lean, and open a little toward the hem.
        const lean = squeeze * (1 - up) * 0.7 * Math.sin(phase * 0.31 + 1.7);
        const wave = Math.sin(phase + lean);
        const ripple = (1 - squeeze) * Math.sin(up * Math.PI) * (
          0.55 * Math.sin(cloth * 0.052 + time * 0.8) + 0.4 * Math.sin(cloth * 0.021 - time * 0.53 + up * 2)
        ) * wind;
        // Hung from rollers a foot apart, it falls in long soft folds from the top.
        const crease = (1 - squeeze) * (0.44 * Math.sin(cloth * 0.262) + 0.16 * Math.sin(cloth * 0.61 + 1)) * (0.3 + 0.7 * up ** 1.5);
        const hang = drag * (1 - up) ** 1.6 * MathUtils.smoothstep(cloth / length, 0, 0.5);
        position.setXYZ(
          i, ANCHOR - at - hang, DECK + 0.7 + up * tall,
          PLANE + depth * 1.25 + wave * depth * (1.12 - 0.16 * up) + ripple + crease,
        );
        surface.setZ(i, 1 - squeeze * (0.32 - 0.32 * wave));
      }
    }
    position.needsUpdate = true;
    surface.needsUpdate = true;
    clothNormals(position, normal);
    return ANCHOR - place(length).at;
  };
  geometry.computeBoundingSphere();
  return { geometry, update };
}

function clothNormals(position: BufferAttribute, normal: BufferAttribute): void {
  const at = position.array;
  const wide = COLUMNS + 1;
  for (let row = 0; row <= ROWS; row += 1) {
    for (let column = 0; column <= COLUMNS; column += 1) {
      const i = row * wide + column;
      const [left, right] = [(column < COLUMNS ? i + 1 : i) * 3, (column > 0 ? i - 1 : i) * 3];
      const [low, high] = [(row > 0 ? i - wide : i) * 3, (row < ROWS ? i + wide : i) * 3];
      const [ax, ay, az] = [at[right] - at[left], at[right + 1] - at[left + 1], at[right + 2] - at[left + 2]];
      const [bx, by, bz] = [at[high] - at[low], at[high + 1] - at[low + 1], at[high + 2] - at[low + 2]];
      const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const scale = 1 / (Math.hypot(x, y, z) || 1);
      normal.setXYZ(i, x * scale, y * scale, z * scale);
    }
  }
  normal.needsUpdate = true;
}
