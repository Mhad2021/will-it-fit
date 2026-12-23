// The furniture: finds the drawing for an item and builds it once for each look it comes in, so forty boxes with their
// own handwriting are a dozen geometries and two mattresses share one.

import type { LoadItem } from '../../engine/contract.ts';
import { hash } from '../labelSheet.ts';
import { APPLIANCES } from './appliances.ts';
import { BEDS } from './beds.ts';
import { BOXES } from './boxes.ts';
import type { Built } from './kit.ts';
import { Model } from './kit.ts';
import { MUSIC } from './music.ts';
import { SEATS } from './seats.ts';
import { STORAGE } from './storage.ts';
import type { Draw, Look } from './types.ts';
import { WHEELS } from './wheels.ts';
import { YARD } from './yard.ts';

export const DRAWINGS: Record<string, Draw> = { ...SEATS, ...BEDS, ...STORAGE, ...APPLIANCES, ...BOXES, ...MUSIC, ...WHEELS, ...YARD };

// How many looks a kind comes in. Few enough that a load shares its geometries, many enough that boxes differ.
const LOOKS: Record<string, number> = {
  small_box: 18, medium_box: 22, large_box: 18, dish_box: 10, wardrobe_box: 8, tote: 12, suitcase: 12, plant: 2,
};

const lookNumber = ({ uid, kind }: LoadItem): number => hash(uid) % (LOOKS[kind] ?? 1);

function lookOf(item: LoadItem): Look {
  const number = lookNumber(item);
  let picks = 0;
  return {
    number, kind: item.kind, fragile: item.fragile,
    pick: (choices) => {
      picks += 1;
      return choices[hash(`${item.kind} ${number} ${picks}`) % choices.length];
    },
  };
}

// Two items with the same key look alike and share a geometry.
export function modelKey(item: LoadItem): string {
  const { kind, size: { l, h, w }, fragile } = item;
  return [kind in DRAWINGS ? kind : 'custom', l, h, w, fragile ? 'fragile' : '', lookNumber(item)].join(' ');
}

export function drawModel(item: LoadItem): Model {
  const m = new Model();
  (DRAWINGS[item.kind] ?? DRAWINGS.custom)(m, item.size, lookOf(item));
  return m;
}

// Cartons are drawn without the shade of a floor: they stand on each other more often than on the ground.
const IN_CARTONS = new Set(['tv', 'small_tv', 'floor_lamp', 'custom', 'mirror']);

export function buildModel(item: LoadItem): Built {
  return drawModel(item).build(item.size, { floor: item.group !== 'box' && !IN_CARTONS.has(item.kind) });
}
