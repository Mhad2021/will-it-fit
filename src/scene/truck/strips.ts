// The two strips that measure the box: the tape painted on the rail under the load, and the track on the wall behind
// it. Their pattern repeats every foot and does not stretch when the box grows, so more feet come into view instead.

import { BufferAttribute, BufferGeometry, CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { BRAND, GRAIN } from '../palette.ts';
import type { BoxSize } from './stretch.ts';
import { DECK, DRAWN } from './stretch.ts';

interface Strip {
  // Up from the floor of the box.
  y: number;
  tall: number;
  // On the rail by the curb, or on the wall across from it.
  wall: boolean;
  // Its share of the texture, from the bottom.
  band: [number, number];
}

const STRIPS: Strip[] = [
  { y: -6.9, tall: 6.6, wall: false, band: [0, 0.5] },
  { y: 21, tall: 5, wall: true, band: [0.5, 1] },
  { y: 53, tall: 5, wall: true, band: [0.5, 1] },
];

const FOOT = 256;

// One foot of the tape, in the lower half, and one foot of the track, in the upper.
export function footTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = FOOT;
  canvas.height = FOOT;
  const pen = canvas.getContext('2d');
  if (pen) {
    const half = FOOT / 2;
    pen.fillStyle = BRAND.orange;
    pen.fillRect(0, half, FOOT, half);
    pen.fillStyle = '#FFF6E8';
    for (let inch = 0; inch < 12; inch += 1) {
      const tall = inch === 0 ? 1 : inch === 6 ? 0.56 : inch % 3 === 0 ? 0.4 : 0.22;
      const thick = inch === 0 ? 10 : 6;
      pen.fillRect((inch * FOOT) / 12 - (inch === 0 ? 0 : thick / 2), half, thick, half * tall);
    }
    pen.fillStyle = '#B4BABF';
    pen.fillRect(0, 0, FOOT, half);
    pen.fillStyle = '#CFD4D8';
    pen.fillRect(0, 6, FOOT, 12);
    pen.fillRect(0, half - 18, FOOT, 12);
    pen.fillStyle = '#3A3F46';
    for (let slot = 0; slot < 6; slot += 1) {
      pen.beginPath();
      pen.roundRect((slot * FOOT) / 6 + 13, 34, 17, 60, 8);
      pen.fill();
    }
    pen.fillStyle = BRAND.orange;
    pen.fillRect(0, 0, 9, half);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

const corners = <T>(values: T[]): T[] => STRIPS.flatMap(() => [0, 1, 2, 3].flatMap(() => values));

export function stripGeometry(): { geometry: BufferGeometry; setSize: (size: BoxSize) => void } {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(STRIPS.length * 12), 3);
  const uv = new BufferAttribute(new Float32Array(STRIPS.length * 8), 2);
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(corners([0, 0, 1])), 3));
  geometry.setAttribute('surface', new BufferAttribute(new Float32Array(corners([0.5, 0, 1, GRAIN.print])), 4));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(corners([1, 1, 1])), 3));
  geometry.setIndex(STRIPS.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  const setSize = ({ length, width }: BoxSize) => {
    STRIPS.forEach(({ y, tall, wall, band: [low, high] }, i) => {
      const z = wall ? -width + 0.5 : 3.36;
      const [foot, head] = [DECK + y, DECK + y + tall];
      position.set([-length, foot, z, 0, foot, z, 0, head, z, -length, head, z], i * 12);
      uv.set([length / 12, low, 0, low, 0, high, length / 12, high], i * 8);
    });
    position.needsUpdate = true;
    uv.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
  setSize(DRAWN);
  return { geometry, setSize };
}
