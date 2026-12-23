// The cities, however they are written, and the miles between them against distances people drive.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityLabel, findCity, roadMiles } from './cities.ts';

const labelOf = (text: string) => {
  const match = findCity(text);
  return match && cityLabel(match.city);
};

test('a city is found as people write it', () => {
  const written = {
    dallas: 'Dallas, TX', 'Dallas, TX': 'Dallas, TX', 'Austin Texas': 'Austin, TX',
    NYC: 'New York, NY', LA: 'Los Angeles, CA',
    'New York, New York': 'New York, NY', 'Washington, D.C.': 'Washington, DC', 'st. louis': 'Saint Louis, MO',
    'Ft Worth': 'Fort Worth, TX', 'New Orleans, LA': 'New Orleans, LA', 'Charleston, West Virginia': 'Charleston, WV',
    'winston salem': 'Winston-Salem, NC', 'Dallas, TX 75201': 'Dallas, TX', 'Boston, USA': 'Boston, MA',
    Pittsburg: 'Pittsburgh, PA', Philadelpia: 'Philadelphia, PA', Huoston: 'Houston, TX', Cincinatti: 'Cincinnati, OH',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(written).map((text) => [text, labelOf(text)])), written);
});

test('a name several cities share means the largest, and says which others there are', () => {
  assert.equal(labelOf('Portland'), 'Portland, OR');
  assert.deepEqual(findCity('Portland')!.others.map(cityLabel), ['Portland, ME']);
  assert.equal(labelOf('Portland, Maine'), 'Portland, ME');
  assert.deepEqual(findCity('Portland, Maine')!.others, []);
  assert.deepEqual(['Kansas City', 'Columbus', 'Aurora', 'Wilmington'].map(labelOf),
    ['Kansas City, MO', 'Columbus, OH', 'Aurora, CO', 'Wilmington, NC']);
});

test('a place that is not in the list is no city, whatever it resembles', () => {
  for (const text of ['Marfa', 'Texas', '', 'Paris, France', 'Dallas, CA', 'Atlantis', 'x', '12345', 'Austn, NY']) {
    assert.equal(labelOf(text), null, text);
  }
});

test('the road miles are close to what a truck drives', () => {
  // Miles as route planners give them. The Rockies, at the end, are where a straight line says the least.
  const driven: [string, string, number, number][] = [
    ['Dallas', 'Austin', 195, 0.1], ['New York', 'Los Angeles', 2790, 0.1], ['Chicago', 'Denver', 1003, 0.1],
    ['Atlanta', 'Miami', 662, 0.1], ['Seattle', 'San Francisco', 808, 0.1], ['Boston', 'New York', 215, 0.1],
    ['Houston', 'New Orleans', 348, 0.1], ['Phoenix', 'Los Angeles', 373, 0.1], ['Denver', 'Salt Lake City', 520, 0.2],
  ];
  for (const [from, to, miles, within] of driven) {
    const estimate = roadMiles(findCity(from)!.city, findCity(to)!.city);
    assert.ok(Math.abs(estimate / miles - 1) <= within, `${from} to ${to}: ${estimate} for ${miles}`);
  }
});

test('the miles are the same both ways, and a move inside a city still drives', () => {
  const [dallas, austin] = [findCity('Dallas')!.city, findCity('Austin')!.city];
  assert.equal(roadMiles(dallas, austin), roadMiles(austin, dallas));
  assert.equal(roadMiles(dallas, dallas), 10);
});
