// Every colour and finish of the scene, in one place, so sixty pieces of furniture, a truck and a street look like they
// come from one toy box. A finish is a colour with the way its surface takes the light, and the grain drawn on it.

// The page paints with the same colours (src/app), so the truck belongs to the paper around it.
export const BRAND = {
  blanket: '#1F3F6E',
  form: '#F6E7A8',
  pink: '#F3C6C0',
  ink: '#14233C',
  orange: '#F26B1D',
  white: '#F4EFE4',
  kraft: '#C99A63',
  red: '#D7362B',
  green: '#2FA36B',
} as const;

// What the shader draws over the plain colour (materials.ts). `print` takes its colour from the sheet of labels, and
// `inked` does so over cardboard.
export const GRAIN = { plain: 0, wood: 1, cloth: 2, card: 3, speckle: 4, print: 5, grass: 6, inked: 7, leaf: 8 } as const;
export type Grain = (typeof GRAIN)[keyof typeof GRAIN];

export interface Finish {
  color: string;
  rough: number;
  metal: number;
  grain: Grain;
}

const wood = (color: string, rough = 0.55): Finish => ({ color, rough, metal: 0, grain: GRAIN.wood });
const cloth = (color: string): Finish => ({ color, rough: 0.95, metal: 0, grain: GRAIN.cloth });
const paint = (color: string, rough = 0.42): Finish => ({ color, rough, metal: 0, grain: GRAIN.plain });
const metal = (color: string, rough: number): Finish => ({ color, rough, metal: 0.9, grain: GRAIN.plain });
const stone = (color: string): Finish => ({ color, rough: 0.95, metal: 0, grain: GRAIN.speckle });
const card = (color: string): Finish => ({ color, rough: 0.88, metal: 0, grain: GRAIN.card });

// The same finish in another shade: above 1 lighter, below 1 darker.
export function shade(finish: Finish, by: number): Finish {
  const channels = [1, 3, 5].map((at) => Math.round(Math.min(255, parseInt(finish.color.slice(at, at + 2), 16) * by)));
  return { ...finish, color: `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}` };
}

export const WALNUT = wood('#6E4229');
export const OAK = wood('#D2A468');
export const TEAK = wood('#9A6239');
export const BIRCH = wood('#E8CFA2');
export const DARK_WOOD = wood('#4B2D1E', 0.45);
export const PINE = wood('#DDB57C', 0.8);
export const DECK = wood('#B98A56', 0.7);

export const MUSTARD = cloth('#DE9E26');
export const TEAL = cloth('#237A80');
export const RUST = cloth('#B94E2B');
export const SAGE = cloth('#8A9A78');
export const DUSK = cloth('#5E7FA3');
export const OAT = cloth('#D9CBB0');
export const CREAM = cloth('#F3EAD8');
export const BLUSH = cloth('#E2A697');
export const NAVY = cloth('#24406B');
export const CHARCOAL = cloth('#41454D');
export const TICKING = cloth('#E9E2D2');
export const COGNAC: Finish = { color: '#A4562B', rough: 0.5, metal: 0, grain: GRAIN.plain };

export const ENAMEL = paint('#F4F2EC', 0.3);
export const MINT = paint('#A9CDBB', 0.28);
export const SAGE_PAINT = paint('#93A58A', 0.5);
export const OLIVE_PAINT = paint('#6F7A56', 0.45);
export const RED_PAINT = paint('#C5362B', 0.35);
export const ORANGE_PAINT = paint(BRAND.orange, 0.36);
export const YELLOW_PAINT = paint('#EDB73A', 0.4);
export const BLUE_PAINT = paint('#2E5E94', 0.4);
export const NAVY_PAINT = paint('#22395F', 0.4);
export const WHITE_PAINT = paint(BRAND.white, 0.5);
export const LACQUER = paint('#17181B', 0.16);
export const SAFE_GREEN = paint('#2C4640', 0.4);

export const STEEL: Finish = { color: '#C9CED2', rough: 0.36, metal: 0.55, grain: GRAIN.plain };
export const CHROME = metal('#E4E6E8', 0.16);
export const BRASS = metal('#D2A44A', 0.3);
export const IRON: Finish = { color: '#3A3D43', rough: 0.55, metal: 0.4, grain: GRAIN.plain };
export const ALUMINIUM: Finish = { color: '#BFC4C8', rough: 0.5, metal: 0.5, grain: GRAIN.plain };

export const PLASTIC = paint('#2A2C31', 0.6);
export const GREY_PLASTIC = paint('#9A9EA3', 0.6);
export const RUBBER: Finish = { color: '#212227', rough: 0.92, metal: 0, grain: GRAIN.plain };
export const SCREEN = paint('#15202B', 0.12);
export const GLASS_DARK = paint('#22323D', 0.08);
export const IVORY = paint('#F7F1E1', 0.35);

export const KRAFT = card(BRAND.kraft);
export const TAPE: Finish = { color: '#DDB681', rough: 0.35, metal: 0, grain: GRAIN.plain };

export const ASPHALT = stone('#6A6B6E');
export const CONCRETE = stone('#D8D0C2');
export const CURBSTONE = stone('#C6BBA8');
export const SOIL = stone('#7B5840');
export const GRAVEL = stone('#9C9084');
export const GRASS: Finish = { color: '#7E9C50', rough: 1, metal: 0, grain: GRAIN.grass };
export const LEAF: Finish = { color: '#4E7F45', rough: 0.55, metal: 0, grain: GRAIN.leaf };
export const TERRACOTTA = stone('#C8703F');

// A painted surface in any colour, for the things that come in several.
export const paintOf = paint;

// A finish whose colour comes from the sheet of labels, over a plain base.
export const print = (base: string, rough = 0.7): Finish => ({ color: base, rough, metal: 0, grain: GRAIN.print });
