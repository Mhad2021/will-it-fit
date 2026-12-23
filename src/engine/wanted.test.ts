// What a model, a page or another app sends, read by the one reader they share: what it accepts, what it corrects, and
// the words it answers a mistake with.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderKey, readOrder, readTrip } from './trip.ts';
import { countOf, itemsFor, readWanted } from './wanted.ts';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const BOX = { name: 'crate', length_in: 20, width_in: 20, height_in: 20, weight_lb: 40 };
const uid = () => 'x-1';

test('names and sets become things, measured ones ride in a crate of whole inches', () => {
  const { wanted, taken, unknown } = readWanted({
    items: [{ item: 'queen_bed', count: 2 }, { item: 'couch', count: '3' }, { item: 'horse', count: 1 }],
    custom: [{ ...BOX, length_in: 20.2, count: 2 }],
  });
  assert.deepEqual(wanted.items, [{ item: 'queen_bed', count: 2 }, { item: 'sofa', count: 3 }]);
  assert.deepEqual(taken, ['"couch" as Sofa']);
  assert.deepEqual(unknown, ['"horse": give its size in `custom`']);
  assert.equal(countOf(wanted), 2 * 4 + 3 + 2);
  const crate = itemsFor(wanted, uid).at(-1)!;
  assert.deepEqual([crate.size, crate.weight, crate.bears, crate.label], [{ l: 21, h: 20, w: 20 }, 40, 0, 'crate']);
});

test('a value outside its range is answered with the range and what was sent', () => {
  const refused: [Record<string, unknown>, RegExp][] = [
    [{ items: 'sofa' }, /`items` is a list of at most 100 objects\. It was "sofa"/],
    [{ items: [{ item: 'sofa', count: 0 }] }, /`items\.count` is a whole number from 1 to 150\. It was 0/],
    [{ items: [{ item: 'sofa', count: 1.5 }] }, /whole number from 1 to 150\. It was 1\.5/],
    [{ items: [{ item: 'sofa', count: 1e9 }] }, /It was 1000000000/],
    [{ items: [{ item: 7, count: 1 }] }, /`items\.item` is the name of a thing/],
    [{ items: [{ item: 'sofa', count: 1, price: 1 }] }, /An entry of `items` takes `item`, `count`, and no `price`/],
    [{ custom: [{ ...BOX, height_in: 'tall' }] }, /`custom\.height_in` is a number from 0\.1 to 480\. It was "tall"/],
    [{ custom: [{ ...BOX, weight_lb: Infinity }] }, /`custom\.weight_lb` is a number/],
    [{ custom: [{ ...BOX, name: '' }] }, /`custom\.name` says what the thing is/],
    [{ custom: [{ ...BOX, bears: 900 }] }, /and no `bears`/],
    [{ items: Array.from({ length: 101 }, () => ({ item: 'sofa', count: 1 })) }, /at most 100 objects/],
  ];
  for (const [args, message] of refused) {
    assert.throws(() => readWanted(args), message);
  }
});

test('a trip takes what is given, says how it read an ambiguous city, and refuses what no truck can do', () => {
  const read = readTrip({ from: 'dallas', stairs_to: '2' }, NOW);
  assert.deepEqual(read, { change: { from: 'Dallas, TX', stairsTo: 2 }, notes: [] });
  assert.deepEqual(readTrip({ to: 'Portland' }, NOW).notes, ['Took Portland as Portland, OR, not Portland, ME.']);
  assert.deepEqual(readTrip({ to: 'Huoston' }, NOW).notes, ['Took Huoston as Houston, TX.']);
  assert.deepEqual(readTrip({ from: null, date: '2027-02-28' }, NOW).change, { date: '2027-02-28' });
  assert.throws(() => readTrip({ from: 'Marfa' }, NOW), /`from` is a large US city.*"Marfa" is not in the list: give the nearest/);
  assert.throws(() => readTrip({ stairs_from: -1 }, NOW), /`stairs_from` is a whole number from 0 to 20/);
  for (const date of ['2027-02-29', '2027-13-01', '2026-12-01', '2029-01-01', 'tomorrow', '2027-1-9', 20270109]) {
    assert.throws(() => readTrip({ date }, NOW), /`date` is a day from today, 2026-12-23, to a year ahead/, String(date));
  }
});

test('one load and trip have one key, whatever order they are told in, and any other load has another', () => {
  const key = (args: Record<string, unknown>) => orderKey(readOrder(args, NOW).order);
  const items = [{ item: 'sofa', count: 1 }, { item: 'desk', count: 2 }];
  const base = { items, custom: [{ ...BOX, count: 1 }], from: 'Dallas', to: 'Austin' };
  assert.equal(key(base), key({ ...base, items: [...items].reverse(), from: 'Dallas, TX', date: '2027-01-09' }));
  const others = [
    { ...base, items: [{ item: 'sofa', count: 2 }, { item: 'desk', count: 2 }] }, { ...base, to: 'Houston' },
    { ...base, custom: [{ ...BOX, height_in: 21, count: 1 }] }, { ...base, stairs_to: 1 }, { ...base, custom: [] },
  ];
  assert.equal(new Set([base, ...others].map(key)).size, 6);
});
