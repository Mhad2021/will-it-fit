// Paints the sheet of labels (labelSheet.ts): marker writing on boxes, tape, printed cartons, the arcade's art, the
// licence plate. One sheet for the whole scene, so a hundred boxes with their own handwriting share one texture.

import { CanvasTexture, SRGBColorSpace } from 'three';
import { LIVERY_FONT, MARKER_FONT } from '../app/fonts.ts';
import type { Print, Spot } from './labelSheet.ts';
import { PRINT_SPOTS, SCRIBBLES, scribbleSpot, SHEET } from './labelSheet.ts';
import { seeded } from './materials.ts';
import { BRAND } from './palette.ts';

type Pen = CanvasRenderingContext2D;

const INK = '#1C2130';

// Sets the size at which the text fills the width or the height, whichever comes first.
function fitText(pen: Pen, text: string, { font, weight = 400, width, height }: { font: string; weight?: number; width: number; height: number }): number {
  pen.font = `${weight} 100px ${font}`;
  const box = pen.measureText(text);
  const tall = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
  const size = 100 * Math.min(width / Math.max(box.width, 1), height / Math.max(tall, 1));
  pen.font = `${weight} ${size}px ${font}`;
  return size;
}

// Writes the text so its ink, not its line, sits in the middle of the point.
function inkText(pen: Pen, text: string, x: number, y: number): void {
  const box = pen.measureText(text);
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.fillText(text, x, y + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
}

function scribble(pen: Pen, text: string, { x, y, w, h }: Spot, random: () => number): void {
  pen.save();
  pen.translate(x + w / 2, y + h / 2);
  pen.rotate((random() - 0.5) * 0.07);
  pen.fillStyle = INK;
  pen.strokeStyle = INK;
  pen.lineCap = 'round';
  const flourish = random();
  const lined = flourish < 0.45;
  fitText(pen, text, { font: MARKER_FONT, width: w * 0.86, height: h * (lined ? 0.56 : 0.66) });
  const wide = Math.min(pen.measureText(text).width / 2, w * 0.44);
  inkText(pen, text, 0, lined ? -h * 0.08 : 0);
  if (lined) {
    pen.lineWidth = 7;
    pen.beginPath();
    pen.moveTo(-wide, h * 0.31);
    pen.quadraticCurveTo(0, h * (0.28 + random() * 0.05), wide, h * 0.3);
    if (flourish < 0.2) {
      pen.moveTo(-wide * 0.7, h * 0.4);
      pen.quadraticCurveTo(0, h * 0.37, wide * 0.8, h * 0.39);
    }
    pen.stroke();
  }
  pen.restore();
}

function arrowUp(pen: Pen, x: number, y: number, size: number): void {
  pen.beginPath();
  pen.moveTo(x, y - size);
  pen.lineTo(x + size * 0.62, y - size * 0.25);
  pen.lineTo(x + size * 0.24, y - size * 0.25);
  pen.lineTo(x + size * 0.24, y + size * 0.7);
  pen.lineTo(x - size * 0.24, y + size * 0.7);
  pen.lineTo(x - size * 0.24, y - size * 0.25);
  pen.lineTo(x - size * 0.62, y - size * 0.25);
  pen.closePath();
  pen.fill();
}

function wineGlass(pen: Pen, x: number, y: number, size: number): void {
  pen.beginPath();
  pen.moveTo(x - size * 0.45, y - size);
  pen.lineTo(x + size * 0.45, y - size);
  pen.bezierCurveTo(x + size * 0.5, y - size * 0.2, x + size * 0.25, y, x + size * 0.09, y + size * 0.05);
  pen.lineTo(x + size * 0.09, y + size * 0.55);
  pen.lineTo(x + size * 0.4, y + size * 0.7);
  pen.lineTo(x - size * 0.4, y + size * 0.7);
  pen.lineTo(x - size * 0.09, y + size * 0.55);
  pen.lineTo(x - size * 0.09, y + size * 0.05);
  pen.bezierCurveTo(x - size * 0.25, y, x - size * 0.5, y - size * 0.2, x - size * 0.45, y - size);
  pen.fill();
}

// What a box maker prints on the flap: the size in block letters, and which way is up.
function carton(name: string, detail: string) {
  return (pen: Pen, { x, y, w, h }: Spot) => {
    pen.fillStyle = BRAND.ink;
    pen.globalAlpha = 0.82;
    fitText(pen, name, { font: LIVERY_FONT, weight: 900, width: w * 0.62, height: h * 0.5 });
    inkText(pen, name, x + w * 0.35, y + h * 0.36);
    fitText(pen, detail, { font: LIVERY_FONT, weight: 700, width: w * 0.6, height: h * 0.2 });
    inkText(pen, detail, x + w * 0.35, y + h * 0.8);
    arrowUp(pen, x + w * 0.79, y + h * 0.52, h * 0.38);
    arrowUp(pen, x + w * 0.92, y + h * 0.52, h * 0.38);
    pen.globalAlpha = 1;
  };
}

function fragile(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = BRAND.red;
  pen.fillRect(x, y, w, h);
  pen.fillStyle = '#FFF6E8';
  pen.fillRect(x, y + 5, w, 4);
  pen.fillRect(x, y + h - 9, w, 4);
  for (let i = 0; i < 3; i += 1) {
    const middle = x + (w / 3) * (i + 0.5);
    fitText(pen, 'FRAGILE', { font: LIVERY_FONT, weight: 900, width: w * 0.2, height: h * 0.54 });
    inkText(pen, 'FRAGILE', middle - 22, y + h / 2);
    wineGlass(pen, middle + w * 0.115, y + h * 0.54, h * 0.3);
  }
}

function reflective(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#F7F3EA';
  pen.fillRect(x, y, w, h);
  pen.fillStyle = BRAND.red;
  pen.fillRect(x, y, w * 0.55, h);
}

function licence(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#F8F4E6';
  pen.fillRect(x, y, w, h);
  pen.strokeStyle = BRAND.blanket;
  pen.lineWidth = 5;
  pen.strokeRect(x + 7, y + 7, w - 14, h - 14);
  pen.fillStyle = BRAND.blanket;
  fitText(pen, 'WILL 1T F1T', { font: LIVERY_FONT, weight: 800, width: w * 0.84, height: h * 0.42 });
  inkText(pen, 'WILL 1T F1T', x + w / 2, y + h * 0.56);
  fitText(pen, 'MOVING DAY', { font: LIVERY_FONT, weight: 700, width: w * 0.4, height: h * 0.12 });
  inkText(pen, 'MOVING DAY', x + w / 2, y + h * 0.21);
}

function doorSign(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#FFFFFF';
  fitText(pen, 'WILL IT FIT?', { font: LIVERY_FONT, weight: 900, width: w * 0.9, height: h * 0.4 });
  pen.fillStyle = BRAND.ink;
  inkText(pen, 'WILL IT FIT?', x + w / 2, y + h * 0.3);
  fitText(pen, 'MOVERS OF EVERYTHING · US DOT 1F3F6E', { font: LIVERY_FONT, weight: 700, width: w * 0.9, height: h * 0.16 });
  inkText(pen, 'MOVERS OF EVERYTHING · US DOT 1F3F6E', x + w / 2, y + h * 0.7);
}

// The picture on a television carton: the set itself, showing hills at sunset.
function television(pen: Pen, { x, y, w, h }: Spot): void {
  const [left, top, wide, tall] = [x + w * 0.2, y + h * 0.1, w * 0.6, h * 0.62];
  pen.fillStyle = '#16181D';
  pen.fillRect(left, top, wide, tall);
  const sky = pen.createLinearGradient(0, top, 0, top + tall);
  sky.addColorStop(0, '#2F6C93');
  sky.addColorStop(0.55, '#F0A25B');
  sky.addColorStop(1, '#F6D28A');
  pen.fillStyle = sky;
  pen.fillRect(left + 8, top + 8, wide - 16, tall - 16);
  pen.save();
  pen.beginPath();
  pen.rect(left + 8, top + 8, wide - 16, tall - 16);
  pen.clip();
  pen.fillStyle = '#FBEBC0';
  pen.beginPath();
  pen.arc(left + wide * 0.64, top + tall * 0.52, tall * 0.13, 0, Math.PI * 2);
  pen.fill();
  [['#B9583B', 0.6, 0.2], ['#7B3B3E', 0.72, 0.55], ['#3B2B3F', 0.86, 0.85]].forEach(([color, base, shift]) => {
    pen.fillStyle = String(color);
    pen.beginPath();
    pen.moveTo(left, top + tall);
    for (let i = 0; i <= 24; i += 1) {
      pen.lineTo(left + (wide * i) / 24, top + tall * (Number(base) - 0.09 * Math.sin(i * 0.42 + Number(shift) * 9)));
    }
    pen.lineTo(left + wide, top + tall);
    pen.fill();
  });
  pen.restore();
  pen.fillStyle = '#16181D';
  pen.fillRect(left + wide * 0.2, top + tall, 10, h * 0.05);
  pen.fillRect(left + wide * 0.8, top + tall, 10, h * 0.05);
  pen.fillStyle = BRAND.ink;
  fitText(pen, '4K ULTRA HD', { font: LIVERY_FONT, weight: 900, width: w * 0.42, height: h * 0.13 });
  inkText(pen, '4K ULTRA HD', x + w * 0.5, y + h * 0.89);
  arrowUp(pen, x + w * 0.07, y + h * 0.82, h * 0.1);
  arrowUp(pen, x + w * 0.12, y + h * 0.82, h * 0.1);
  wineGlass(pen, x + w * 0.9, y + h * 0.84, h * 0.09);
}

// The game in the arcade cabinet is our own: FORKLIFT FRENZY, a forklift against a warehouse. Each letter is a color.
const FORKLIFT = [
  '..FFFFFF.M......',
  '..F....F.M......',
  '..F.HH.F.M......',
  '..F.HH.F.M......',
  '..F.SS.F.M......',
  'BBBBSSBBBM......',
  'BBBBBBBBBM......',
  'BBBBBBBBBM......',
  'BBBBBBBBBM......',
  'BWWBBBWWBMMMMMM.',
  '.WW...WW........',
];
const CARTON = ['KKTTKK', 'KKTTKK', 'KKTTKK', 'KKKKKK', 'KKKKKK'];

function sprite(pen: Pen, rows: string[], { x, y, pixel }: { x: number; y: number; pixel: number }, colors: Record<string, string>): void {
  rows.forEach((row, j) => [...row].forEach((letter, i) => {
    if (colors[letter]) {
      pen.fillStyle = colors[letter];
      pen.fillRect(x + i * pixel, y + j * pixel, pixel + 0.3, pixel + 0.3);
    }
  }));
}

const BOX_COLORS = { K: '#C99A63', T: '#EBD0A2' };

function marquee(pen: Pen, { x, y, w, h }: Spot): void {
  const glow = pen.createLinearGradient(x, 0, x + w, 0);
  glow.addColorStop(0, '#F26B1D');
  glow.addColorStop(1, '#EDB73A');
  pen.fillStyle = glow;
  pen.fillRect(x, y, w, h);
  pen.fillStyle = BRAND.ink;
  fitText(pen, 'FORKLIFT FRENZY', { font: LIVERY_FONT, weight: 900, width: w * 0.66, height: h * 0.62 });
  inkText(pen, 'FORKLIFT FRENZY', x + w * 0.57, y + h / 2);
  const truck = { F: BRAND.ink, M: BRAND.ink, W: BRAND.ink, B: '#F4EFE4', H: '#D7362B', S: BRAND.ink };
  sprite(pen, FORKLIFT, { x: x + 14, y: y + h / 2 - 34, pixel: 5.6 }, truck);
  sprite(pen, CARTON, { x: x + 71, y: y + h / 2 - 12, pixel: 5.6 }, { K: '#A8713C', T: '#F4EFE4' });
}

// The game: racks of cartons, a truck waiting at the dock, and the forklift with one more on its way there.
function gameScreen(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#12233A';
  pen.fillRect(x, y, w, h);
  pen.fillStyle = '#2B8A8A';
  pen.fillRect(x, y + h * 0.88, w, h * 0.12);
  for (const [row, count] of [[0, 3], [1, 2], [2, 3]]) {
    const shelf = y + h * (0.36 + row * 0.2);
    pen.fillStyle = '#F26B1D';
    pen.fillRect(x + 12, shelf, 118, 5);
    for (let i = 0; i < count; i += 1) {
      sprite(pen, CARTON, { x: x + 18 + ((i * 2 + row) % 4) * 28, y: shelf - 22, pixel: 4.4 }, i % 2 ? { K: '#EDB73A', T: '#FFF1C9' } : BOX_COLORS);
    }
  }
  pen.fillStyle = '#F26B1D';
  pen.fillRect(x + 12, y + h * 0.3, 4, h * 0.58);
  pen.fillRect(x + 126, y + h * 0.3, 4, h * 0.58);
  sprite(pen, FORKLIFT, { x: x + 146, y: y + h * 0.88 - 60, pixel: 5.4 }, { F: '#F4EFE4', M: '#C9CED2', W: '#0B1420', B: '#EDB73A', H: '#D7362B', S: '#2E5E94' });
  sprite(pen, CARTON, { x: x + 199, y: y + h * 0.88 - 42, pixel: 5.4 }, BOX_COLORS);
  pen.fillStyle = '#F4EFE4';
  pen.fillRect(x + 250, y + h * 0.5, 70, h * 0.32);
  pen.fillStyle = '#12233A';
  pen.fillRect(x + 250, y + h * 0.54, 60, h * 0.24);
  pen.fillStyle = '#0B1420';
  pen.fillRect(x + 272, y + h * 0.8, 22, 22);
  pen.fillStyle = '#F4EFE4';
  pen.font = '700 21px "Courier Prime", monospace';
  pen.textAlign = 'left';
  pen.fillText('LOADED 0420', x + 14, y + 30);
  pen.fillText('DOCK 3', x + 226, y + 30);
}

function arcadeSide(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#1E3A63';
  pen.fillRect(x, y, w, h);
  ['#F26B1D', '#EDB73A', '#F4EFE4', '#2B8A8A'].forEach((color, i) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(x, y + h * (0.98 - i * 0.09));
    pen.lineTo(x + w, y + h * (0.6 - i * 0.09));
    pen.lineTo(x + w, y + h * (0.66 - i * 0.09));
    pen.lineTo(x, y + h * (1.04 - i * 0.09));
    pen.fill();
  });
  const pixel = w * 0.052;
  sprite(pen, FORKLIFT, { x: x + w * 0.08, y: y + h * 0.13, pixel }, { F: '#F4EFE4', M: '#F4EFE4', W: '#0B1420', B: '#EDB73A', H: '#F26B1D', S: '#F4EFE4' });
  sprite(pen, CARTON, { x: x + w * 0.08 + pixel * 10, y: y + h * 0.13 + pixel * 4, pixel }, BOX_COLORS);
}

function lampPrint(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = BRAND.ink;
  pen.strokeStyle = BRAND.ink;
  pen.beginPath();
  pen.moveTo(x + w * 0.36, y + h * 0.1);
  pen.lineTo(x + w * 0.64, y + h * 0.1);
  pen.lineTo(x + w * 0.78, y + h * 0.27);
  pen.lineTo(x + w * 0.22, y + h * 0.27);
  pen.fill();
  pen.lineWidth = 7;
  pen.beginPath();
  pen.moveTo(x + w / 2, y + h * 0.27);
  pen.lineTo(x + w / 2, y + h * 0.74);
  pen.stroke();
  pen.beginPath();
  pen.ellipse(x + w / 2, y + h * 0.745, w * 0.2, h * 0.018, 0, 0, Math.PI * 2);
  pen.fill();
  fitText(pen, 'LAMP', { font: LIVERY_FONT, weight: 900, width: w * 0.7, height: h * 0.12 });
  inkText(pen, 'LAMP', x + w / 2, y + h * 0.88);
}

function stickers(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#FFFFFF';
  pen.fillRect(x, y, w, h);
  [['IST', BRAND.red], ['ROMA', '#2B8A8A'], ['NYC', BRAND.orange], ['LISBOA', BRAND.blanket]].forEach(([city, color], i) => {
    const [cx, cy, r] = [x + w * (0.13 + i * 0.247), y + h * 0.5, h * 0.23];
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(cx, cy, r, 0, Math.PI * 2);
    pen.fill();
    pen.strokeStyle = '#FFF6E8';
    pen.lineWidth = 5;
    pen.beginPath();
    pen.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
    pen.stroke();
    pen.fillStyle = '#FFF6E8';
    fitText(pen, city, { font: LIVERY_FONT, weight: 900, width: r * 1.35, height: r * 0.8 });
    inkText(pen, city, cx, cy);
  });
}

// A child's drawing of the new house, for the fridge door.
function drawing(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#FFFDF6';
  pen.fillRect(x, y, w, h);
  pen.lineWidth = 6;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  const line = (color: string, points: [number, number][]) => {
    pen.strokeStyle = color;
    pen.beginPath();
    points.forEach(([a, b], i) => (i === 0 ? pen.moveTo(x + w * a, y + h * b) : pen.lineTo(x + w * a, y + h * b)));
    pen.stroke();
  };
  line('#4F9A4B', [[0.06, 0.82], [0.3, 0.8], [0.6, 0.83], [0.94, 0.81]]);
  line('#C5362B', [[0.24, 0.5], [0.5, 0.28], [0.77, 0.51]]);
  line('#2E5E94', [[0.29, 0.51], [0.3, 0.8], [0.71, 0.8], [0.71, 0.51], [0.29, 0.51]]);
  line('#A9693A', [[0.45, 0.8], [0.45, 0.63], [0.56, 0.63], [0.56, 0.8]]);
  pen.strokeStyle = '#EDB73A';
  pen.beginPath();
  pen.arc(x + w * 0.82, y + h * 0.16, w * 0.09, 0, Math.PI * 2);
  pen.stroke();
}

function readout(text: string, color: string) {
  return (pen: Pen, { x, y, w, h }: Spot) => {
    pen.fillStyle = '#10161E';
    pen.fillRect(x, y, w, h);
    pen.fillStyle = color;
    fitText(pen, text, { font: '"Courier Prime", monospace', weight: 700, width: w * 0.84, height: h * 0.58 });
    inkText(pen, text, x + w / 2, y + h / 2);
  };
}

// The marks on the rails of the cargo box: 2 to 26 feet, one every two.
function feet(ink: string, paper: string) {
  return (pen: Pen, { x, y, w, h }: Spot) => {
    const cell = w / 13;
    pen.fillStyle = paper;
    pen.fillRect(x, y, w, h);
    pen.fillStyle = ink;
    for (let i = 0; i < 13; i += 1) {
      const text = `${(i + 1) * 2}`;
      fitText(pen, text, { font: LIVERY_FONT, weight: 900, width: cell * 0.84, height: h * 0.84 });
      inkText(pen, text, x + cell * (i + 0.5), y + h / 2);
    }
  };
}

function bikeScreen(pen: Pen, { x, y, w, h }: Spot): void {
  pen.fillStyle = '#13202F';
  pen.fillRect(x, y, w, h);
  pen.fillStyle = '#EDB73A';
  for (let i = 0; i < 12; i += 1) {
    const tall = h * (0.16 + 0.3 * Math.abs(Math.sin(i * 0.8)));
    pen.fillRect(x + w * 0.08 + i * w * 0.071, y + h * 0.88 - tall, w * 0.05, tall);
  }
  pen.fillStyle = '#F4EFE4';
  fitText(pen, '18:42', { font: LIVERY_FONT, weight: 800, width: w * 0.4, height: h * 0.2 });
  inkText(pen, '18:42', x + w * 0.3, y + h * 0.22);
}

function record(pen: Pen, { x, y, w }: Spot): void {
  pen.fillStyle = '#FFFFFF';
  pen.fillRect(x, y, w, w);
  pen.fillStyle = BRAND.orange;
  pen.beginPath();
  pen.arc(x + w / 2, y + w / 2, w * 0.4, 0, Math.PI * 2);
  pen.fill();
}

const PAINT: Record<Print, (pen: Pen, spot: Spot) => void> = {
  fragile, reflective, plate: licence, dot: doorSign,
  small_box: carton('SMALL', '1.5 CU FT'), medium_box: carton('MEDIUM', '3.0 CU FT'), large_box: carton('LARGE', '4.5 CU FT'),
  dish_box: carton('DISH PACK', '5.2 CU FT'), wardrobe_box: carton('WARDROBE', '12 CU FT'), care: carton('THIS WAY UP', 'HANDLE WITH CARE'),
  tv: television, marquee, stickers, drawing, screen: gameScreen, arcade: arcadeSide, lamp: lampPrint,
  clock: readout('4:52', '#FF9A4D'), washer: readout('COTTON 40°  1:24', '#BFE4F0'), bike: bikeScreen, record,
  feet: feet(BRAND.ink, '#FFFFFF'), feetLight: feet('#FFF6E8', BRAND.orange),
};

export function paintLabels(canvas: HTMLCanvasElement): void {
  canvas.width = SHEET;
  canvas.height = SHEET;
  const pen = canvas.getContext('2d');
  if (!pen) {
    return;
  }
  pen.fillStyle = '#FFFFFF';
  pen.fillRect(0, 0, SHEET, SHEET);
  const random = seeded(23);
  SCRIBBLES.forEach((text) => scribble(pen, text, scribbleSpot(text), random));
  for (const [name, spot] of Object.entries(PRINT_SPOTS) as [Print, Spot][]) {
    pen.save();
    pen.beginPath();
    pen.rect(spot.x, spot.y, spot.w, spot.h);
    pen.clip();
    PAINT[name](pen, spot);
    pen.restore();
  }
}

export function labelTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  paintLabels(canvas);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
