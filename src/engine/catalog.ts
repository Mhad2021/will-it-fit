// What a home holds, with the size, the weight and the ways a mover stands each thing in a truck. Sizes are of common
// US models, in inches, as length by height by depth, and weights are in pounds. `bears` is what the top may carry
// once wrapped in a moving blanket. A set, such as a king bed, is loaded as its parts.

import type { ItemGroup, LoadItem, Size, TruckSpec, Turn } from './contract.ts';

export interface CatalogEntry {
  label: string;
  group: ItemGroup;
  size: Size;
  weight: number;
  turns: Turn[];
  bears: number;
  fragile?: boolean;
  // Other words a visitor or a model uses for it.
  also?: string[];
}

const UP: Turn[] = ['flat', 'flatTurned'];
const ANY: Turn[] = ['flat', 'flatTurned', 'onEnd', 'onEndTurned', 'onSide', 'onSideTurned'];
const ON_SIDE: Turn[] = ['onSide', 'onSideTurned'];
const UP_OR_END: Turn[] = ['flat', 'flatTurned', 'onEnd', 'onEndTurned'];

const size = (l: number, h: number, w: number): Size => ({ l, h, w });

export const CATALOG = {
  // Beds, in the parts a crew carries.
  king_mattress: { label: 'King mattress', group: 'mattress', size: size(80, 11, 76), weight: 130, turns: ON_SIDE, bears: 0 },
  queen_mattress: { label: 'Queen mattress', group: 'mattress', size: size(80, 11, 60), weight: 100, turns: ON_SIDE, bears: 0 },
  full_mattress: { label: 'Full mattress', group: 'mattress', size: size(75, 10, 54), weight: 75, turns: ON_SIDE, bears: 0, also: ['double mattress'] },
  twin_mattress: { label: 'Twin mattress', group: 'mattress', size: size(75, 9, 38), weight: 55, turns: ON_SIDE, bears: 0, also: ['single mattress'] },
  box_spring: { label: 'Box spring', group: 'mattress', size: size(80, 9, 60), weight: 65, turns: ON_SIDE, bears: 0 },
  half_box_spring: { label: 'Half box spring', group: 'mattress', size: size(80, 9, 38), weight: 45, turns: ON_SIDE, bears: 0 },
  bed_frame: { label: 'Bed frame, taken apart', group: 'furniture', size: size(82, 12, 14), weight: 90, turns: UP_OR_END, bears: 60 },
  headboard: { label: 'Headboard', group: 'furniture', size: size(78, 48, 5), weight: 60, turns: UP, bears: 0 },
  crib: { label: 'Crib, taken apart', group: 'furniture', size: size(54, 30, 9), weight: 45, turns: UP, bears: 0, also: ['cot'] },

  // Seats.
  sofa: { label: 'Sofa', group: 'furniture', size: size(84, 34, 38), weight: 180, turns: UP_OR_END, bears: 80, also: ['couch', 'settee'] },
  loveseat: { label: 'Loveseat', group: 'furniture', size: size(60, 34, 38), weight: 130, turns: UP_OR_END, bears: 80, also: ['2 seater', 'two seater'] },
  sectional_long: { label: 'Sectional, long side', group: 'furniture', size: size(90, 34, 38), weight: 170, turns: UP_OR_END, bears: 80 },
  sectional_chaise: { label: 'Sectional, chaise', group: 'furniture', size: size(64, 34, 38), weight: 130, turns: UP_OR_END, bears: 80 },
  armchair: { label: 'Armchair', group: 'furniture', size: size(36, 38, 36), weight: 80, turns: UP, bears: 30, also: ['accent chair', 'club chair'] },
  recliner: { label: 'Recliner', group: 'furniture', size: size(40, 42, 38), weight: 110, turns: UP, bears: 30 },
  ottoman: { label: 'Ottoman', group: 'furniture', size: size(30, 18, 24), weight: 30, turns: UP, bears: 60, also: ['footstool', 'pouf'] },
  dining_chair: { label: 'Dining chair', group: 'furniture', size: size(19, 38, 21), weight: 15, turns: UP, bears: 0, also: ['chair', 'kitchen chair'] },
  bar_stool: { label: 'Bar stool', group: 'furniture', size: size(17, 30, 17), weight: 15, turns: UP, bears: 20, also: ['stool'] },
  office_chair: { label: 'Office chair', group: 'furniture', size: size(26, 44, 26), weight: 40, turns: UP, bears: 0, also: ['desk chair', 'gaming chair'] },

  // Tables, storage and desks.
  coffee_table: { label: 'Coffee table', group: 'furniture', size: size(48, 18, 24), weight: 50, turns: UP, bears: 150 },
  side_table: { label: 'Side table', group: 'furniture', size: size(22, 24, 22), weight: 25, turns: UP, bears: 60, also: ['end table'] },
  dining_table: { label: 'Dining table', group: 'furniture', size: size(66, 30, 36), weight: 130, turns: UP, bears: 120, also: ['kitchen table'] },
  desk: { label: 'Desk', group: 'furniture', size: size(56, 30, 28), weight: 110, turns: UP, bears: 150 },
  tv_stand: { label: 'TV stand', group: 'furniture', size: size(60, 24, 18), weight: 90, turns: UP, bears: 200, also: ['media console', 'tv console'] },
  dresser: { label: 'Dresser', group: 'furniture', size: size(62, 34, 20), weight: 160, turns: UP, bears: 250, also: ['chest of drawers'] },
  nightstand: { label: 'Nightstand', group: 'furniture', size: size(22, 26, 18), weight: 40, turns: UP, bears: 100, also: ['bedside table'] },
  wardrobe: { label: 'Wardrobe', group: 'furniture', size: size(44, 74, 24), weight: 200, turns: UP, bears: 60, also: ['armoire'] },
  bookshelf: { label: 'Bookshelf', group: 'furniture', size: size(36, 72, 12), weight: 90, turns: UP, bears: 60, also: ['bookcase', 'shelves', 'shelf'] },
  filing_cabinet: { label: 'Filing cabinet', group: 'furniture', size: size(15, 52, 26), weight: 110, turns: UP, bears: 150, also: ['file cabinet'] },

  // Appliances and screens.
  fridge: { label: 'Refrigerator', group: 'appliance', size: size(36, 70, 33), weight: 280, turns: UP, bears: 100, also: ['refrigerator', 'fridge freezer'] },
  mini_fridge: { label: 'Mini fridge', group: 'appliance', size: size(20, 34, 20), weight: 60, turns: UP, bears: 80 },
  stove: { label: 'Stove', group: 'appliance', size: size(30, 47, 27), weight: 170, turns: UP, bears: 120, also: ['oven', 'range', 'cooker'] },
  dishwasher: { label: 'Dishwasher', group: 'appliance', size: size(24, 34, 25), weight: 80, turns: UP, bears: 120 },
  washer: { label: 'Washer', group: 'appliance', size: size(27, 39, 30), weight: 170, turns: UP, bears: 200, also: ['washing machine'] },
  dryer: { label: 'Dryer', group: 'appliance', size: size(27, 39, 30), weight: 130, turns: UP, bears: 200, also: ['tumble dryer'] },
  microwave: { label: 'Microwave', group: 'appliance', size: size(22, 13, 17), weight: 35, turns: UP, bears: 40 },
  tv: { label: '65 inch TV, boxed', group: 'odd', size: size(62, 38, 8), weight: 60, turns: UP, bears: 0, fragile: true, also: ['television', 'big tv', '65 inch tv', '75 inch tv', '55 inch tv'] },
  small_tv: { label: '43 inch TV, boxed', group: 'odd', size: size(42, 27, 7), weight: 30, turns: UP, bears: 0, fragile: true, also: ['monitor', 'computer screen'] },

  // The things people ask about.
  upright_piano: { label: 'Upright piano', group: 'odd', size: size(58, 48, 25), weight: 480, turns: UP, bears: 60, also: ['piano'] },
  grand_piano: { label: 'Grand piano, on its side', group: 'odd', size: size(62, 60, 24), weight: 560, turns: UP, bears: 0, also: ['baby grand'] },
  hot_tub: { label: 'Hot tub, on its side', group: 'odd', size: size(84, 84, 36), weight: 750, turns: UP, bears: 0, also: ['jacuzzi', 'spa'] },
  pool_table: { label: 'Pool table, crated', group: 'odd', size: size(92, 16, 50), weight: 650, turns: UP, bears: 400, also: ['billiard table'] },
  ping_pong_table: { label: 'Ping pong table, folded', group: 'odd', size: size(60, 62, 22), weight: 150, turns: UP, bears: 0, also: ['table tennis table'] },
  arcade_cabinet: { label: 'Arcade cabinet', group: 'odd', size: size(28, 70, 34), weight: 270, turns: UP, bears: 40, also: ['arcade machine', 'pinball'] },
  gun_safe: { label: 'Safe', group: 'odd', size: size(28, 60, 24), weight: 600, turns: UP, bears: 200, also: ['safe'] },
  treadmill: { label: 'Treadmill, folded', group: 'odd', size: size(40, 62, 34), weight: 230, turns: UP, bears: 0 },
  exercise_bike: { label: 'Exercise bike', group: 'odd', size: size(42, 50, 22), weight: 110, turns: UP, bears: 0, also: ['peloton', 'spin bike'] },
  bicycle: { label: 'Bicycle', group: 'odd', size: size(68, 42, 14), weight: 30, turns: UP, bears: 0, also: ['bike'] },
  motorcycle: { label: 'Motorcycle', group: 'odd', size: size(84, 44, 32), weight: 420, turns: UP, bears: 0, also: ['motorbike', 'scooter'] },
  lawn_mower: { label: 'Lawn mower, folded', group: 'odd', size: size(36, 26, 22), weight: 75, turns: UP, bears: 0, also: ['mower'] },
  grill: { label: 'Grill', group: 'odd', size: size(52, 46, 24), weight: 110, turns: UP, bears: 0, also: ['bbq', 'barbecue'] },
  tool_chest: { label: 'Tool chest', group: 'odd', size: size(42, 40, 18), weight: 180, turns: UP, bears: 200, also: ['toolbox'] },
  kayak: { label: 'Kayak', group: 'odd', size: size(120, 14, 28), weight: 55, turns: UP, bears: 0, also: ['canoe'] },
  surfboard: { label: 'Surfboard, in its bag', group: 'odd', size: size(84, 22, 5), weight: 14, turns: ['flat', 'flatTurned', 'onSide', 'onSideTurned'], bears: 0, fragile: true },
  guitar: { label: 'Guitar, in its case', group: 'odd', size: size(44, 17, 7), weight: 20, turns: UP, bears: 0, fragile: true },
  golf_bag: { label: 'Golf bag', group: 'odd', size: size(50, 14, 14), weight: 35, turns: UP_OR_END, bears: 0, also: ['golf clubs'] },
  aquarium: { label: 'Aquarium, empty', group: 'odd', size: size(48, 24, 20), weight: 90, turns: UP, bears: 0, fragile: true, also: ['fish tank'] },
  plant: { label: 'Potted plant', group: 'odd', size: size(20, 48, 20), weight: 25, turns: UP, bears: 0, fragile: true, also: ['house plant'] },
  floor_lamp: { label: 'Floor lamp, boxed', group: 'odd', size: size(14, 62, 14), weight: 15, turns: UP, bears: 0, fragile: true, also: ['lamp'] },
  mirror: { label: 'Mirror, crated', group: 'odd', size: size(42, 32, 5), weight: 35, turns: UP, bears: 0, fragile: true, also: ['picture', 'painting', 'framed art'] },
  rug: { label: 'Rug, rolled', group: 'odd', size: size(96, 10, 10), weight: 45, turns: ['flat', 'flatTurned', 'onEnd', 'onEndTurned'], bears: 20, also: ['carpet'] },

  // Cartons, as movers sell them.
  small_box: { label: 'Small box', group: 'box', size: size(17, 13, 13), weight: 35, turns: UP, bears: 140, also: ['book box', 'books'] },
  medium_box: { label: 'Medium box', group: 'box', size: size(18, 16, 18), weight: 35, turns: UP, bears: 110, also: ['box', 'carton'] },
  large_box: { label: 'Large box', group: 'box', size: size(18, 24, 18), weight: 35, turns: UP, bears: 80, also: ['big box'] },
  dish_box: { label: 'Dish box', group: 'box', size: size(18, 28, 18), weight: 55, turns: UP, bears: 90, also: ['dish pack', 'kitchen box'] },
  wardrobe_box: { label: 'Wardrobe box', group: 'box', size: size(24, 46, 20), weight: 45, turns: UP, bears: 40 },
  tote: { label: 'Plastic tote', group: 'box', size: size(28, 16, 18), weight: 40, turns: UP, bears: 120, also: ['bin', 'storage bin'] },
  suitcase: { label: 'Suitcase', group: 'box', size: size(20, 29, 12), weight: 35, turns: UP, bears: 40, also: ['luggage'] },
} satisfies Record<string, CatalogEntry>;

export type CatalogKind = keyof typeof CATALOG;

// What a crew takes apart or carries in pieces.
export const SETS: Record<string, { label: string; parts: [CatalogKind, number][]; also?: string[] }> = {
  king_bed: { label: 'King bed', parts: [['king_mattress', 1], ['half_box_spring', 2], ['bed_frame', 1], ['headboard', 1]] },
  queen_bed: { label: 'Queen bed', parts: [['queen_mattress', 1], ['box_spring', 1], ['bed_frame', 1], ['headboard', 1]], also: ['bed'] },
  full_bed: { label: 'Full bed', parts: [['full_mattress', 1], ['bed_frame', 1]], also: ['double bed'] },
  twin_bed: { label: 'Twin bed', parts: [['twin_mattress', 1], ['bed_frame', 1]], also: ['single bed', 'kids bed'] },
  bunk_bed: { label: 'Bunk bed', parts: [['twin_mattress', 2], ['bed_frame', 2]] },
  sectional: { label: 'Sectional sofa', parts: [['sectional_long', 1], ['sectional_chaise', 1]], also: ['l shaped sofa', 'corner sofa', 'l sofa'] },
  washer_dryer: { label: 'Washer and dryer', parts: [['washer', 1], ['dryer', 1]] },
  dining_set: { label: 'Dining table and four chairs', parts: [['dining_table', 1], ['dining_chair', 4]] },
};

// The inside of the four common rental and moving trucks. The names are the lengths people know them by.
export const TRUCKS: TruckSpec[] = [
  { id: '10', name: '10 ft truck', inside: { length: 119, height: 74, width: 76 }, maxLoad: 2850 },
  { id: '15', name: '15 ft truck', inside: { length: 180, height: 86, width: 92 }, maxLoad: 6385 },
  { id: '20', name: '20 ft truck', inside: { length: 234, height: 86, width: 92 }, maxLoad: 5605 },
  { id: '26', name: '26 ft truck', inside: { length: 314, height: 99, width: 98 }, maxLoad: 12859 },
];

export const CUBIC_INCHES_PER_CU_FT = 1728;

// An item of the catalog, ready to load.
export function catalogItem(kind: CatalogKind, uid: string): LoadItem {
  const { label, group, size: natural, weight, turns, bears, fragile = false }: CatalogEntry = CATALOG[kind];
  return { uid, kind, label, group, size: { ...natural }, weight, turns: [...turns], bears, fragile };
}

// Something the catalog does not know, measured by the visitor, which rides in a crate of that size.
export function crateItem(uid: string, label: string, natural: Size, weight: number): LoadItem {
  return { uid, kind: 'custom', label, group: 'odd', size: { ...natural }, weight, turns: [...UP], bears: 0, fragile: true };
}

export const EVERY_TURN = ANY;
