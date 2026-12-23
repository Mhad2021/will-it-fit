// A ledger in memory, for the tests, for `vite dev` and for a page that keeps the desk itself. Every step runs without
// a pause, so two calls at once cannot both enter the same key. `kept` reads and writes the whole ledger as text, which
// lets a page keep it in the tab.

import type { Ledger } from './office.ts';

interface Entry {
  value: unknown;
  until: number;
}

export interface Kept {
  read(): string | null;
  write(text: string): void;
}

// What was kept, or an empty ledger when the text is not one.
function entriesIn(kept: Kept | undefined): Map<string, Entry> {
  try {
    return new Map(JSON.parse(kept?.read() ?? '[]') as [string, Entry][]);
  } catch {
    return new Map();
  }
}

export function memoryLedger(now: () => number = Date.now, kept?: Kept): Ledger {
  const entries = entriesIn(kept);
  const live = (key: string) => {
    const entry = entries.get(key);
    return entry && entry.until > now() ? entry : undefined;
  };
  const set = (key: string, value: unknown, until: number) => {
    for (const old of entries.keys()) {
      if (!live(old)) {
        entries.delete(old);
      }
    }
    // A copy, as a database would keep, so nobody changes an entry through an object they still hold.
    entries.set(key, { value: structuredClone(value), until });
    kept?.write(JSON.stringify([...entries]));
  };
  return {
    read: async (key) => structuredClone(live(key)?.value),
    write: async (key, value, until) => set(key, value, until),
    enter: async (key, value, until) => {
      if (live(key)) {
        return false;
      }
      set(key, value, until);
      return true;
    },
    list: async (prefix) => [...entries.keys()].filter((key) => key.startsWith(prefix) && live(key))
      .map((key) => structuredClone(entries.get(key)!.value)),
  };
}
