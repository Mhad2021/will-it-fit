// What people call their things, matched to the catalog. A model picks names from the list it is given, but it also
// writes `couch`, `L shaped sofa`, `65" TV` or `dining chairs` as the visitor said them, and a visitor's words should
// load the truck at once instead of costing another round. The name of a thing is read by its last word, as English
// has it: a desk lamp is a lamp, and a piano bench is no piano.

import { CATALOG, SETS } from './catalog.ts';
import type { CatalogEntry, CatalogKind } from './catalog.ts';

export const KINDS = Object.keys(CATALOG) as CatalogKind[];
export const SET_NAMES = Object.keys(SETS);
// Every name `add_items` takes.
export const NAMES: string[] = [...SET_NAMES, ...KINDS];

export const isKind = (name: string): name is CatalogKind => Object.hasOwn(CATALOG, name);
export const isSet = (name: string) => Object.hasOwn(SETS, name);
export const labelOf = (name: string) => (isKind(name) ? CATALOG[name].label : SETS[name].label);

// The words the catalog leaves out: a bare word people use for the usual one, and names whose last word misleads.
const MORE_WORDS: Record<string, string[]> = {
  sectional: ['l shaped couch', 'l couch', 'sectional couch', 'corner couch'],
  queen_mattress: ['mattress'],
  dining_table: ['table'],
  sofa: ['sofa bed', 'futon', 'sleeper', 'couch bed'],
  exercise_bike: ['stationary bike', 'peloton bike'],
  motorcycle: ['dirt bike'],
  bookshelf: ['shelving unit', 'shelving'],
  tv: ['flat screen'],
  fridge: ['freezer'],
  headboard: ['bed headboard'],
  nightstand: ['night stand', 'night table'],
  tv_stand: ['entertainment center', 'tv unit'],
  crib: ['baby bed'],
  upright_piano: ['keyboard piano'],
};
const FILLERS = new Set(['a', 'an', 'the', 'my', 'our', 'some', 'of', 'size', 'sized']);
// The largest screen that still counts as the small TV, in inches.
const SMALL_SCREEN = 49;

const IRREGULAR: Record<string, string> = { shelves: 'shelf', bookshelves: 'bookshelf', pianos: 'piano' };

function singular(word: string): string {
  if (IRREGULAR[word]) {
    return IRREGULAR[word];
  }
  if (/(?:ch|sh|x|ss)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (/[^aeiou]ies$/.test(word)) {
    return `${word.slice(0, -3)}y`;
  }
  return /[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word;
}

function wordsOf(name: string): string[] {
  return name.toLowerCase()
    .replace(/(\d+)\s*(?:"|''|”|″|-?\s*in(?:ch(?:es)?)?\b)/g, '$1 inch ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim().split(' ').map(singular).filter((word) => word !== '' && !FILLERS.has(word));
}

const phrases: { words: string[]; name: string }[] = [
  ...SET_NAMES.map((name) => ({ name, label: SETS[name].label, also: SETS[name].also })),
  ...KINDS.map((name) => ({ name, label: CATALOG[name].label, also: (CATALOG[name] as CatalogEntry).also })),
].flatMap(({ name, label, also = [] }) => [name, label, label.split(',')[0], ...also, ...(MORE_WORDS[name] ?? [])]
  .map((phrase) => ({ words: wordsOf(phrase), name })));

const same = (a: string[], b: string[]) => a.length === b.length && a.every((word, i) => word === b[i]);

function screenOf(words: string[]): string | undefined {
  const inches = words.map(Number).find((size) => size >= 10 && size <= 120);
  const isScreen = words.some((word) => word === 'tv' || word === 'television');
  if (inches === undefined || !isScreen || words.at(-1) === 'stand') {
    return undefined;
  }
  return inches <= SMALL_SCREEN ? 'small_tv' : 'tv';
}

// The catalog kind or the set a name means, or null when nothing in the catalog is that thing.
export function matchName(name: string): string | null {
  if (isKind(name) || isSet(name)) {
    return name;
  }
  const whole = wordsOf(name);
  const exact = phrases.find(({ words }) => same(words, whole));
  if (exact) {
    return exact.name;
  }
  // What stands after `with`, `for` or `in`, or in brackets, tells more about the thing and does not name it.
  const words = wordsOf(name.split(/\(|,|\bwith\b|\bfor\b|\bin\b(?!ch)|\bof\b/i)[0]);
  const last = words.at(-1);
  const screen = screenOf(words);
  if (screen || last === undefined) {
    return screen ?? null;
  }
  const within = phrases.filter((phrase) => (
    phrase.words.includes(last) && phrase.words.every((word) => words.includes(word))
  ));
  return within.sort((a, b) => b.words.length - a.words.length)[0]?.name ?? null;
}

// The names that share a word with one the catalog does not know, for an answer a model can act on.
export function closeNames(name: string, most = 4): string[] {
  const words = wordsOf(name);
  const sharing = phrases.filter((phrase) => phrase.words.some((word) => words.includes(word)));
  return [...new Set(sharing.map((phrase) => phrase.name))].slice(0, most);
}
