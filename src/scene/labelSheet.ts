// Where each label is on the one sheet they are all painted on: what people wrote on their boxes, tape, printed cartons,
// the arcade's art, the licence plate. The models point at a label by name; labelPainter.ts paints them. Kept apart
// from the painting so models can be built and tested without a browser.

import type { Region } from './models/kit.ts';

export const SHEET = 2048;

// What people write on boxes. `scribblesFor` gives each kind of box what would be in it.
export const SCRIBBLES = [
  'KITCHEN', 'BOOKS', 'CABLES??', 'XMAS', 'MISC', 'DO NOT DROP', 'BATHROOM', '?', 'BEDROOM', 'GARAGE', 'KIDS ROOM',
  'POTS + PANS', 'PILLOWS', 'MOM’S STUFF', 'OPEN FIRST', 'TOOLS', 'OFFICE', 'SHOES', 'TAXES 2019', 'JUNK DRAWER', 'LEGO',
  'HEAVY!!', 'WINTER COATS', 'NOT SURE', 'DONATE?', 'RECORDS', 'COFFEE STUFF', 'GOOD PLATES',
] as const;
export type Scribble = (typeof SCRIBBLES)[number];

const WRITES: Record<string, Scribble[]> = {
  small_box: ['BOOKS', 'RECORDS', 'LEGO', 'HEAVY!!', 'TOOLS', 'TAXES 2019', 'CABLES??', 'BOOKS', 'COFFEE STUFF'],
  medium_box: ['KITCHEN', 'BATHROOM', 'MISC', 'OFFICE', 'KIDS ROOM', '?', 'CABLES??', 'JUNK DRAWER', 'OPEN FIRST', 'GARAGE', 'SHOES'],
  large_box: ['PILLOWS', 'BEDROOM', 'XMAS', 'MOM’S STUFF', 'NOT SURE', 'KIDS ROOM', 'DONATE?', 'MISC', 'WINTER COATS'],
  dish_box: ['GOOD PLATES', 'KITCHEN', 'DO NOT DROP', 'POTS + PANS', 'MOM’S STUFF'],
  wardrobe_box: ['WINTER COATS', 'BEDROOM', 'SHOES', 'NOT SURE'],
  tote: ['XMAS', 'GARAGE', 'TOOLS', 'CABLES??', 'WINTER COATS', 'LEGO'],
};

// A number that stays the same for a name, to pick one of several looks.
export function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  }
  return (value ^ (value >>> 15)) >>> 0;
}

export function scribbleFor(kind: string, look: number): Scribble {
  const choices = WRITES[kind] ?? SCRIBBLES;
  return choices[look % choices.length];
}

// Every other label with its width and height on the sheet, laid out in rows in this order.
const PRINTS = {
  fragile: [1024, 80], reflective: [512, 80], plate: [256, 128], dot: [256, 128],
  small_box: [340, 130], medium_box: [340, 130], large_box: [340, 130], dish_box: [340, 130], wardrobe_box: [340, 130], care: [340, 130],
  tv: [768, 400], marquee: [512, 128], stickers: [512, 256], drawing: [200, 256],
  screen: [320, 256], arcade: [256, 400], lamp: [200, 400],
  clock: [128, 64], washer: [256, 64], bike: [256, 160], record: [128, 128], feet: [1024, 64], feetLight: [1024, 64],
} satisfies Record<string, [number, number]>;
export type Print = keyof typeof PRINTS;

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SCRIBBLE_SPOT = { w: SHEET / 4, h: 128 };

export function scribbleSpot(text: Scribble): Spot {
  const at = SCRIBBLES.indexOf(text);
  return { x: (at % 4) * SCRIBBLE_SPOT.w, y: Math.floor(at / 4) * SCRIBBLE_SPOT.h, ...SCRIBBLE_SPOT };
}

function layOut(): Record<Print, Spot> {
  let [x, y, row] = [0, Math.ceil(SCRIBBLES.length / 4) * SCRIBBLE_SPOT.h, 0];
  const spots = Object.entries(PRINTS).map(([name, [w, h]]) => {
    if (x + w > SHEET) {
      [x, y, row] = [0, y + row, 0];
    }
    const spot = { x, y, w, h };
    x += w;
    row = Math.max(row, h);
    return [name, spot];
  });
  return Object.fromEntries(spots) as Record<Print, Spot>;
}

export const PRINT_SPOTS = layOut();

// A spot as the texture knows it, from the bottom up. A little of its edge is left out, so a label far from the camera
// does not take on its neighbour's ink. `part` takes a slice of the spot, as shares of it from the left and the top.
export function regionOf({ x, y, w, h }: Spot, [from, top, to, bottom] = [0, 0, 1, 1]): Region {
  const edge = 2;
  return [
    (x + edge + (w - 2 * edge) * from) / SHEET, 1 - (y + edge + (h - 2 * edge) * bottom) / SHEET,
    (x + edge + (w - 2 * edge) * to) / SHEET, 1 - (y + edge + (h - 2 * edge) * top) / SHEET,
  ];
}

export const printed = (name: Print, part?: [number, number, number, number]): Region => regionOf(PRINT_SPOTS[name], part);
export const scribbled = (text: Scribble): Region => regionOf(scribbleSpot(text));
