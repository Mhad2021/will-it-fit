// The painted side of the truck: WILL IT FIT? in block letters with a shade, over a hazard orange stripe, and YES. IT
// FITS. once the truck is held. It is the page's headline, so it is drawn as a sign painter would: the letters are pulled
// to fill the side they are on, as wide and as tall as the truck allows, and the shade falls away from the sun.

import { CanvasTexture, SRGBColorSpace } from 'three';
import { LIVERY_FONT } from '../../app/fonts.ts';
import type { TruckId } from '../../engine/contract.ts';
import { BRAND } from '../palette.ts';

type Pen = CanvasRenderingContext2D;

interface Word {
  text: string;
  // Its box on the side, in inches from the lower left.
  x: number;
  y: number;
  w: number;
  h: number;
  face: string;
  shade: string;
}

const WIDE = 2048;

const inkOf = (pen: Pen, text: string) => {
  const box = pen.measureText(text);
  return {
    w: box.actualBoundingBoxLeft + box.actualBoundingBoxRight, h: box.actualBoundingBoxAscent + box.actualBoundingBoxDescent,
    left: box.actualBoundingBoxLeft, up: box.actualBoundingBoxAscent,
  };
};

// Draws a word stretched to its box: the shade first, stepped away from the letters, then a gap of bare paint, then
// the letters.
function paintWord(pen: Pen, { text, x, y, w, h, face, shade }: Word, scale: number, tall: number): void {
  pen.font = `900 200px ${LIVERY_FONT}`;
  const ink = inkOf(pen, text);
  const place = (dx: number, dy: number, color: string) => {
    pen.save();
    pen.translate((x + dx) * scale, (tall - y - h + dy) * scale);
    pen.scale((w * scale) / ink.w, (h * scale) / ink.h);
    pen.fillStyle = color;
    pen.fillText(text, ink.left, ink.up);
    pen.restore();
  };
  const depth = h * 0.066;
  const steps = Math.ceil(depth * scale);
  for (let step = steps; step > 0; step -= 1) {
    place((depth * step) / steps, (depth * step) / steps, shade);
  }
  // The gap is as wide across as it is down, whatever the letters were stretched by.
  for (let i = 0; i < 24; i += 1) {
    const turn = (i / 24) * Math.PI * 2;
    place(Math.cos(turn) * depth * 0.4, Math.sin(turn) * depth * 0.4, BRAND.white);
  }
  place(0, 0, face);
}

export interface Side {
  id: TruckId;
  length: number;
  height: number;
  // Whether the question has its answer.
  answered: boolean;
}

type Lockup = 'one' | 'two';

// The two halves of what the side says, and how much of one line each takes.
const QUESTION = { first: 'WILL IT', second: 'FIT?', share: [0.6, 0.345] };
const ANSWER = { first: 'YES. IT', second: 'FITS.', share: [0.535, 0.41] };

function words({ length, height, answered }: Side, lockup: Lockup): Word[] {
  const [low, high] = [20, height - 7.5];
  const [left, wide] = [8, length - 18];
  const [navy, orange] = [BRAND.ink, BRAND.orange];
  const { first, second, share: [one, two] } = answered ? ANSWER : QUESTION;
  if (lockup === 'one') {
    const h = Math.min(high - low, wide * 0.29);
    const y = low + (high - low - h) / 2;
    return [
      { text: first, x: left, y, w: wide * one, h, face: navy, shade: orange },
      { text: second, x: left + wide * (1 - two), y, w: wide * two, h, face: orange, shade: navy },
    ];
  }
  const gap = 5.4;
  const upper = (high - low - gap) * 0.44;
  return [
    { text: first, x: left, y: high - upper, w: wide, h: upper, face: navy, shade: orange },
    { text: second, x: left, y: low, w: wide, h: high - low - gap - upper, face: orange, shade: navy },
  ];
}

// What makes a sheet of cloth a truck's curtain: a hem with eyelets along the top, and straps with buckles that pull it
// tight below.
function fittings(pen: Pen, { length, height, scale }: { length: number; height: number; scale: number }): void {
  const box = (color: string, [x, y]: [number, number], [w, h]: [number, number]) => {
    pen.fillStyle = color;
    pen.fillRect(x * scale, (height - y - h) * scale, w * scale, h * scale);
  };
  box('#DDD3BF', [0, height - 2.6], [length, 0.35]);
  const eyes = Math.round(length / 12);
  for (let i = 0; i < eyes; i += 1) {
    const x = ((i + 0.5) / eyes) * length;
    pen.fillStyle = '#8E9298';
    pen.beginPath();
    pen.arc(x * scale, 1.3 * scale, 0.62 * scale, 0, Math.PI * 2);
    pen.fill();
  }
  const straps = Math.round(length / 22);
  for (let i = 0; i < straps; i += 1) {
    const x = ((i + 0.5) / straps) * length;
    box(BRAND.ink, [x - 0.65, 0], [1.3, 3.4]);
    box('#A9AEB4', [x - 1.2, 0.7], [2.4, 1.5]);
    box('#5B616A', [x - 0.7, 1.15], [1.4, 0.6]);
  }
}

// A long truck takes the question on one line.
const lockupOf = ({ length, height }: Side): Lockup => (length / height > 2.5 ? 'one' : 'two');

export function paintLivery(canvas: HTMLCanvasElement, side: Side): void {
  const { id, length, height } = side;
  canvas.width = WIDE;
  canvas.height = Math.round((WIDE * height) / length);
  const pen = canvas.getContext('2d');
  if (!pen) {
    return;
  }
  const scale = WIDE / length;
  const bar = (color: string, from: number, to: number) => {
    pen.fillStyle = color;
    pen.fillRect(0, (height - to) * scale, WIDE, (to - from) * scale);
  };
  bar(BRAND.white, 0, height);
  bar(BRAND.orange, 3.4, 11.4);
  bar(BRAND.ink, 12.8, 13.8);
  words(side, lockupOf(side)).forEach((word) => paintWord(pen, word, scale, height));
  fittings(pen, { length, height, scale });
  // Small print in the stripe, as on any rented truck: what it is, and how long.
  pen.fillStyle = BRAND.white;
  pen.textBaseline = 'middle';
  pen.font = `800 ${5.2 * scale}px ${LIVERY_FONT}`;
  pen.letterSpacing = `${0.5 * scale}px`;
  pen.textAlign = 'left';
  pen.fillText('THE TRUCK THAT PACKS ITSELF', 8 * scale, (height - 7.1) * scale);
  pen.textAlign = 'right';
  pen.fillText(`${id} FT`, (length - 9) * scale, (height - 7.1) * scale);
}

export function liveryTexture(): CanvasTexture {
  const texture = new CanvasTexture(document.createElement('canvas'));
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
