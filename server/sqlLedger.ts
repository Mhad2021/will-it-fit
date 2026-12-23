// The desk's ledger in the SQLite table of a Durable Object.

import type { Ledger } from '../src/desk/office.ts';

// The one part of the object's `SqlStorage` the ledger uses, so the tests can run it on Node's own SQLite.
export interface Sql {
  exec(query: string, ...bindings: (string | number)[]): { toArray(): Record<string, unknown>[] };
}

export function sqlLedger(sql: Sql, now: () => number): Ledger {
  sql.exec('CREATE TABLE IF NOT EXISTS ledger (key TEXT PRIMARY KEY, value TEXT NOT NULL, until INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS ledger_until ON ledger (until)');
  const values = (query: string, ...bindings: (string | number)[]) => (
    sql.exec(query, ...bindings).toArray().map(({ value }) => JSON.parse(value as string) as unknown)
  );
  // Each write first drops what has run out, so the table holds what still counts and no more.
  const tidy = () => sql.exec('DELETE FROM ledger WHERE until <= ?', now());
  return {
    read: async (key) => values('SELECT value FROM ledger WHERE key = ? AND until > ?', key, now())[0],
    write: async (key, value, until) => {
      tidy();
      sql.exec('INSERT OR REPLACE INTO ledger (key, value, until) VALUES (?, ?, ?)', key, JSON.stringify(value), until);
    },
    enter: async (key, value, until) => {
      tidy();
      const insert = 'INSERT OR IGNORE INTO ledger (key, value, until) VALUES (?, ?, ?) RETURNING key';
      return sql.exec(insert, key, JSON.stringify(value), until).toArray().length === 1;
    },
    // A range of the key's own index, so a list reads its own rows and not the whole table.
    list: async (prefix) => {
      const end = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
      const select = 'SELECT value FROM ledger WHERE key >= ? AND key < ? AND until > ? ORDER BY rowid';
      return values(select, prefix, end, now());
    },
  };
}
