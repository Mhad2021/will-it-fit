// Keeps the load for the tab's visit, as the SDK keeps the conversation, so a reload never leaves the visitor's AI
// talking about a truck that is empty. What comes back from the storage is checked by the store that reads it.

import type { SavedLoad } from '../engine/store.ts';

const KEY = 'will-it-fit:load';

export function readKept(): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

// A browser that refuses the write, as a full or a blocked storage does, only loses the load at the next reload.
export function keep(load: SavedLoad): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(load));
  } catch {
    // Nothing to do: the page works on without it.
  }
}
