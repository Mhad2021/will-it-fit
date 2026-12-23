// Loads to try the scene with, packed by the engine itself: from nothing to a full 26 ft truck.

import { catalogItem, crateItem, SETS, TRUCKS } from '../src/engine/catalog.ts';
import type { CatalogKind } from '../src/engine/catalog.ts';
import type { LoadItem, LoadPlan } from '../src/engine/contract.ts';
import { packLoad } from '../src/engine/pack.ts';
import { emptyPlan } from '../src/scene/diorama.ts';

type Wanted = [CatalogKind | keyof typeof SETS, number][];

export function home(wanted: Wanted): LoadItem[] {
  return wanted.flatMap(([name, count]) => Array.from({ length: count }, (_, i) => {
    const parts = name in SETS ? SETS[name].parts : [[name as CatalogKind, 1] as [CatalogKind, number]];
    return parts.flatMap(([kind, times]) => Array.from({ length: times }, (_x, j) => catalogItem(kind, `${name}-${i}-${kind}-${j}`)));
  }).flat());
}

export const HOMES: Record<string, LoadItem[]> = {
  three: home([['sofa', 1], ['upright_piano', 1], ['fridge', 1]]),
  studio: home([
    ['queen_bed', 1], ['loveseat', 1], ['armchair', 1], ['coffee_table', 1], ['tv', 1], ['bookshelf', 1], ['nightstand', 1], ['bicycle', 1], ['plant', 1],
    ['floor_lamp', 1], ['suitcase', 2], ['small_box', 6], ['medium_box', 7], ['large_box', 3], ['wardrobe_box', 1],
  ]),
  replay: home([
    ['king_bed', 1], ['sectional', 1], ['tv', 1], ['upright_piano', 1], ['fridge', 1], ['washer_dryer', 1], ['small_box', 12], ['medium_box', 14],
    ['large_box', 8], ['dresser', 1], ['nightstand', 2], ['dining_set', 1], ['coffee_table', 1],
  ]),
  twoBed: home([
    ['king_bed', 1], ['full_bed', 1], ['sofa', 1], ['armchair', 1], ['coffee_table', 1], ['tv_stand', 1], ['tv', 1], ['dining_set', 1], ['bookshelf', 2],
    ['dresser', 1], ['nightstand', 2], ['desk', 1], ['office_chair', 1], ['fridge', 1], ['washer_dryer', 1], ['plant', 2], ['rug', 1], ['mirror', 1],
    ['guitar', 1], ['bicycle', 2], ['floor_lamp', 1], ['small_box', 12], ['medium_box', 14], ['large_box', 8], ['dish_box', 3], ['wardrobe_box', 2],
    ['tote', 4], ['suitcase', 2],
  ]),
  full: home([
    ['king_bed', 1], ['queen_bed', 1], ['twin_bed', 2], ['sectional', 1], ['loveseat', 1], ['recliner', 1], ['armchair', 1], ['ottoman', 1],
    ['coffee_table', 1], ['tv_stand', 1], ['tv', 1], ['small_tv', 1], ['dining_set', 1], ['bar_stool', 3], ['bookshelf', 2], ['dresser', 2], ['nightstand', 3],
    ['wardrobe', 1], ['desk', 2], ['office_chair', 2], ['filing_cabinet', 1], ['fridge', 1], ['washer_dryer', 1], ['upright_piano', 1], ['grill', 1],
    ['lawn_mower', 1], ['tool_chest', 1], ['bicycle', 3], ['treadmill', 1], ['arcade_cabinet', 1], ['plant', 3], ['rug', 2], ['mirror', 2], ['guitar', 2],
    ['aquarium', 1], ['golf_bag', 1], ['surfboard', 1], ['small_box', 18], ['medium_box', 22], ['large_box', 12], ['dish_box', 5], ['wardrobe_box', 4],
    ['tote', 6], ['suitcase', 4],
  ]),
  odd: [
    ...home([['hot_tub', 1], ['grand_piano', 1], ['pool_table', 1], ['motorcycle', 1], ['kayak', 1], ['gun_safe', 1], ['aquarium', 1], ['exercise_bike', 1]]),
    crateItem('moose', 'Moose head', { l: 44, h: 40, w: 30 }, 90), crateItem('trophy', 'My bowling trophies', { l: 26, h: 20, w: 20 }, 40),
  ],
};

const packed = new Map<string, LoadPlan>();

export function planOf(name: string): LoadPlan {
  const truck = TRUCKS.find(({ id }) => name === `empty${id}`);
  const plan = packed.get(name) ?? (truck || name === 'empty' ? emptyPlan(truck) : packLoad(HOMES[name]));
  packed.set(name, plan);
  return plan;
}
