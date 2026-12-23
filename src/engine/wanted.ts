// What someone wants moved, as a model, a page or another app writes it: names of the catalog with a count, and things
// of their own with their measures. The page's tools, the server and its MCP server all read it here, so the same words
// load the same truck everywhere, and a mistake gets an answer that says how to put it right. Nothing in it is a price.

import { catalogItem, crateItem, SETS } from './catalog.ts';
import type { CatalogKind } from './catalog.ts';
import type { LoadItem } from './contract.ts';
import { closeNames, isKind, labelOf, matchName, NAMES } from './words.ts';

export const MOST_OF_ONE = 150;
export const MOST_ITEMS = 300;
const MOST_ENTRIES = 100;
const MOST_INCHES = 480;
const MOST_POUNDS = 5000;
const NAME_LENGTH = 60;

// Something the catalog does not know, in inches and pounds, as it stands.
export interface Measured {
  name: string;
  length_in: number;
  width_in: number;
  height_in: number;
  weight_lb: number;
}

export interface Wanted {
  items: { item: string; count: number }[];
  custom: (Measured & { count: number })[];
}

// The schemas hold only the words of JSON Schema that every AI provider reads. What they cannot say, such as how long a
// name may be, the readers below check and answer in words.
const INCHES = { type: 'number', minimum: 1, maximum: MOST_INCHES };
const POUNDS = { type: 'number', minimum: 1, maximum: MOST_POUNDS };
const MEASURES = {
  name: { type: 'string', description: 'What it is, such as "grandfather clock".' },
  length_in: { ...INCHES, description: 'Its longest side on the floor, in inches.' },
  width_in: { ...INCHES, description: 'Its other side on the floor, in inches.' },
  height_in: { ...INCHES, description: 'Its height, in inches.' },
  weight_lb: { ...POUNDS, description: 'Its weight in pounds. Estimate it when the visitor does not know.' },
};
const COUNT = { type: 'integer', minimum: 1, maximum: MOST_OF_ONE };

export const MEASURED_SCHEMA = { type: 'object', properties: MEASURES, required: Object.keys(MEASURES) };

export const WANTED_SCHEMA = {
  items: {
    type: 'array',
    description: 'What moves, by name. A bed, a sectional or a dining set is loaded as its parts.',
    items: {
      type: 'object',
      properties: { item: { type: 'string', enum: NAMES }, count: COUNT },
      required: ['item', 'count'],
    },
  },
  custom: {
    type: 'array',
    description: 'Things no name in `items` fits, with the size the visitor gave.',
    items: {
      ...MEASURED_SCHEMA, properties: { ...MEASURES, count: COUNT }, required: [...MEASURED_SCHEMA.required, 'count'],
    },
  },
};

type Fields = Record<string, unknown>;

export const isRecord = (value: unknown): value is Fields => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);
const shown = (value: unknown) => JSON.stringify(value)?.slice(0, 80) ?? 'nothing';

interface Range {
  least: number;
  most: number;
  whole?: boolean;
}

// A number in a range. A model may write it as text, such as "3", which counts as the number it names.
export function readNumber(value: unknown, name: string, { least, most, whole = false }: Range): number {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !(number >= least && number <= most) || (whole && !Number.isInteger(number))) {
    const kind = whole ? 'whole number' : 'number';
    throw new Error(`\`${name}\` is a ${kind} from ${least} to ${most}. It was ${shown(value)}.`);
  }
  return number;
}

// Refuses a field nobody reads, such as a price, so a model does not believe it had an effect.
export function refuseOthers(fields: Fields, known: readonly string[], where: string): void {
  const other = Object.keys(fields).find((key) => !known.includes(key));
  if (other !== undefined) {
    const takes = known.length > 0 ? `${known.map((key) => `\`${key}\``).join(', ')}, and` : 'nothing, so';
    throw new Error(`${where} takes ${takes} no \`${other.slice(0, 40)}\`.`);
  }
}

function entriesOf(value: unknown, name: string): Fields[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MOST_ENTRIES || !value.every(isRecord)) {
    throw new Error(`\`${name}\` is a list of at most ${MOST_ENTRIES} objects. It was ${shown(value)}.`);
  }
  return value;
}

const readCount = (value: unknown, name: string) => (
  value === undefined ? 1 : readNumber(value, name, { least: 1, most: MOST_OF_ONE, whole: true })
);

export function readMeasured(fields: Fields, where = 'custom'): Measured {
  const { name } = fields;
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error(`\`${where}.name\` says what the thing is, such as "grandfather clock". It was ${shown(name)}.`);
  }
  // A crate comes in whole inches.
  const inches = (key: string) => (
    Math.ceil(readNumber(fields[key], `${where}.${key}`, { least: 0.1, most: MOST_INCHES }))
  );
  return {
    name: name.trim().slice(0, NAME_LENGTH),
    length_in: inches('length_in'),
    width_in: inches('width_in'),
    height_in: inches('height_in'),
    weight_lb: readNumber(fields.weight_lb, `${where}.weight_lb`, { least: 0.1, most: MOST_POUNDS }),
  };
}

export interface ReadWanted {
  wanted: Wanted;
  // The names that were read as another one, such as `"couch" as Sofa`.
  taken: string[];
  // The names nothing in the catalog matches, each with what to do about it.
  unknown: string[];
}

// The `items` and `custom` of a call. A name that is not in the catalog is matched to the kind it means. One that means
// none is reported in `unknown`, so the rest of a home still loads.
export function readWanted(args: Fields): ReadWanted {
  const unknown: string[] = [];
  const taken: string[] = [];
  const items = entriesOf(args.items, 'items').flatMap((entry) => {
    refuseOthers(entry, ['item', 'count'], 'An entry of `items`');
    const { item } = entry;
    if (typeof item !== 'string' || item.trim() === '') {
      throw new Error(`\`items.item\` is the name of a thing, such as "sofa". It was ${shown(item)}.`);
    }
    const count = readCount(entry.count, 'items.count');
    const known = matchName(item);
    if (known === null) {
      const close = closeNames(item);
      const instead = close.length > 0 ? `use ${close.join(' or ')}, or ` : '';
      unknown.push(`${shown(item)}: ${instead}give its size in \`custom\``);
      return [];
    }
    if (known !== item) {
      taken.push(`${shown(item)} as ${labelOf(known)}`);
    }
    return [{ item: known, count }];
  });
  const custom = entriesOf(args.custom, 'custom').map((entry) => {
    refuseOthers(entry, [...Object.keys(MEASURES), 'count'], 'An entry of `custom`');
    return { ...readMeasured(entry), count: readCount(entry.count, 'custom.count') };
  });
  return { wanted: { items, custom }, taken, unknown };
}

export const partsOf = (item: string): [CatalogKind, number][] => (isKind(item) ? [[item, 1]] : SETS[item].parts);

export function crateOf(uid: string, { name, length_in: l, width_in: w, height_in: h, weight_lb }: Measured): LoadItem {
  return crateItem(uid, name, { l, h, w }, weight_lb);
}

// How many things a home comes to, with its sets taken apart.
export function countOf({ items, custom }: Wanted): number {
  const pieces = (item: string) => partsOf(item).reduce((sum, [, count]) => sum + count, 0);
  return items.reduce((sum, { item, count }) => sum + pieces(item) * count, 0)
    + custom.reduce((sum, { count }) => sum + count, 0);
}

// The things themselves, each with a uid from `nextUid`, which gets the kind it is for.
export function itemsFor({ items, custom }: Wanted, nextUid: (kind: string) => string): LoadItem[] {
  const times = <T>(count: number, make: () => T): T[] => Array.from({ length: count }, make);
  const named = items.flatMap(({ item, count }) => times(count, () => partsOf(item)).flat()
    .flatMap(([kind, each]) => times(each, () => catalogItem(kind, nextUid(kind)))));
  const measured = custom.flatMap(({ count, ...thing }) => times(count, () => crateOf(nextUid('custom'), thing)));
  return [...named, ...measured];
}

// "2 sofas, 1 queen bed": what a call named, for an answer.
export function listOf({ items, custom }: Wanted): string {
  return [
    ...items.map(({ item, count }) => `${count} × ${labelOf(item)}`),
    ...custom.map(({ name, count }) => `${count} × ${name}`),
  ].join(', ');
}
