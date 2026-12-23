// The names people and models use, matched to the catalog.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG, SETS } from './catalog.ts';
import type { CatalogEntry } from './catalog.ts';
import { closeNames, matchName, NAMES } from './words.ts';

test('every name, label and other word of the catalog finds its own thing', () => {
  for (const name of NAMES) {
    assert.equal(matchName(name), name);
  }
  const entries = { ...CATALOG, ...SETS } as Record<string, Pick<CatalogEntry, 'label' | 'also'>>;
  for (const [name, { label, also = [] }] of Object.entries(entries)) {
    for (const word of [label, ...also]) {
      assert.equal(matchName(word), name, word);
    }
  }
});

test('a name is read as people say it', () => {
  const said = {
    couch: 'sofa', Couches: 'sofa', 'my leather couch': 'sofa', 'L shaped sofa': 'sectional',
    'L-shaped couch': 'sectional',
    '65" TV': 'tv', '55-inch television': 'tv', '32 inch TV': 'small_tv', '65 inch TV stand': 'tv_stand',
    'dining chairs': 'dining_chair', boxes: 'medium_box', 'moving boxes': 'medium_box', 'box of books': 'medium_box',
    'book boxes': 'small_box', 'queen size bed': 'queen_bed', 'king-size mattress': 'king_mattress', beds: 'queen_bed',
    'washer/dryer': 'washer_dryer', 'washing machines': 'washer', shelves: 'bookshelf', bookcases: 'bookshelf',
    'guitar in its case': 'guitar', 'refrigerator (side by side)': 'fridge', 'desk lamp': 'floor_lamp',
    'fish tank': 'aquarium',
    'peloton bike': 'exercise_bike', 'mountain bike': 'bicycle', 'dirt bike': 'motorcycle', 'king_bed': 'king_bed',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(said).map((name) => [name, matchName(name)])), said);
});

test('a thing the catalog does not have is not taken for one it has', () => {
  const others = ['piano bench', 'wine cooler', 'air conditioner', 'horse', '', '  ', '65', 'constructor', '__proto__'];
  for (const name of others) {
    assert.equal(matchName(name), null, name);
  }
  assert.deepEqual(closeNames('piano bench'), ['upright_piano', 'grand_piano']);
  assert.deepEqual(closeNames('horse'), []);
});
