// The two ledgers, held to the same promises: the one in memory, and the one in SQLite that runs on Cloudflare, here on
// Node's own SQLite.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { memoryLedger } from '../src/desk/ledger.ts';
import type { Ledger } from '../src/desk/office.ts';
import { sqlLedger } from './sqlLedger.ts';

function sqlite(now: () => number): Ledger {
  const database = new DatabaseSync(':memory:');
  const exec = (query: string, ...bindings: (string | number)[]) => {
    const rows = database.prepare(query).all(...bindings) as Record<string, unknown>[];
    return { toArray: () => rows };
  };
  return sqlLedger({ exec }, now);
}

for (const [name, make] of [['memory', memoryLedger], ['SQLite', sqlite]] as const) {
  test(`the ledger in ${name} writes, enters once, lists by prefix and forgets on time`, async () => {
    let now = 1_000;
    const ledger = make(() => now);
    await ledger.write('request:b', { id: 'b' }, 2_000);
    await ledger.write('request:a', { id: 'a' }, 3_000);
    await ledger.write('requests', { id: 'another' }, 3_000);
    assert.deepEqual(await ledger.list('request:'), [{ id: 'b' }, { id: 'a' }]);
    await ledger.write('request:b', { id: 'b', again: true }, 2_000);
    assert.deepEqual(await ledger.read('request:b'), { id: 'b', again: true });

    const entered = await Promise.all([1, 2, 3].map((value) => ledger.enter('spent:x', value, 2_000)));
    assert.deepEqual([entered, await ledger.read('spent:x')], [[true, false, false], 1]);

    now = 2_000;
    assert.deepEqual([await ledger.read('request:b'), await ledger.list('request:')], [undefined, [{ id: 'a' }]]);
    // What ran out can be entered again, since nothing that is still good refers to it.
    assert.equal(await ledger.enter('spent:x', 4, 5_000), true);
  });

  test(`the ledger in ${name} keeps a copy, so a change to what was written changes nothing`, async () => {
    const ledger = make(() => 0);
    const value = { status: 'waiting', notes: ['one'] };
    await ledger.write('k', value, 10);
    value.notes.push('two');
    ((await ledger.read('k')) as typeof value).notes.push('three');
    assert.deepEqual(await ledger.read('k'), { status: 'waiting', notes: ['one'] });
    assert.deepEqual([await ledger.read('constructor'), await ledger.read('__proto__')], [undefined, undefined]);
  });
}

test('a ledger kept in a tab comes back after a reload, and garbage in the tab is an empty ledger', async () => {
  let text: string | null = null;
  const kept = { read: () => text, write: (next: string) => {
    text = next;
  } };
  await memoryLedger(() => 0, kept).write('request:a', { id: 'a' }, 10);
  assert.deepEqual(await memoryLedger(() => 0, kept).read('request:a'), { id: 'a' });
  for (const garbage of ['', '{', '7', '{"a":1}', '[1]', '[null]', '[["request:a"]]', '[["request:a",3]]']) {
    text = garbage;
    assert.deepEqual(await memoryLedger(() => 0, kept).list('request:'), []);
  }
});
