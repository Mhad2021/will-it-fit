// The one place the load lives. The visitor's model changes it through the tools (src/tools), the page's own buttons
// change it here, and the page, the 3D truck and the desk read it. Each change makes a new state object and leaves the
// old one as it was, so React's `useSyncExternalStore` works with `subscribe` and `get`.

import type { Ghost, LoadItem, LoadPlan, Quote, Trip } from './contract.ts';
import { packLoad } from './pack.ts';
import { MAX_DISCOUNT, NO_TRIP, priceLoad } from './quote.ts';
import { orderKey, orderOf, readTrip } from './trip.ts';
import type { Order } from './trip.ts';
import { countOf, isRecord, itemsFor, MOST_ITEMS, readMeasured } from './wanted.ts';
import type { Measured, Wanted } from './wanted.ts';
import { isKind } from './words.ts';

// A truck the desk holds for the visitor, as the bill stamps it.
export interface HeldTruck {
  number: string;
  date: string;
  window: string;
}

export interface LoadState {
  items: LoadItem[];
  plan: LoadPlan;
  // The thing the visitor asked about without adding it.
  ghost: Ghost | null;
  trip: Trip;
  // The page's preview of the price. The desk signs the one that counts.
  quote: Quote;
  discountPercent: number;
  // The truck held for this very load and trip, or null once either is another one.
  hold: HeldTruck | null;
  // Goes up with each change.
  version: number;
}

type SavedItem = { uid: string; kind: string } | ({ uid: string } & Measured);

// The load in a form that goes through JSON, for the page to keep in the tab.
export interface SavedLoad {
  session: string;
  items: SavedItem[];
  trip: { from?: string; to?: string; date?: string; stairs_from: number; stairs_to: number };
  discountPercent: number;
  hold?: HeldTruck;
}

export interface LoadStore {
  // The visitor's id at the desk, which knows a visitor by nothing else. It is random, and it is a secret: whoever has
  // it can hold a truck in the visitor's name.
  readonly session: string;
  get(): LoadState;
  subscribe(listener: () => void): () => void;
  // Loads things in one packing, and returns them with their uids.
  add(wanted: Wanted): LoadItem[];
  // Takes things off by uid, and returns them.
  remove(uids: readonly string[]): LoadItem[];
  // Empties the truck. The trip stays.
  clear(): void;
  setTrip(change: Partial<Trip>): void;
  setGhost(ghost: Ghost | null): void;
  // A discount the dispatcher approved, for the order with this key (trip.ts), or for the load and the trip as they
  // are.
  setDiscount(percent: number, forOrder?: string): void;
  // A truck the desk holds for that order, which is the load as it is unless `forOrder` says otherwise, on the day of
  // the hold.
  setHold(hold: HeldTruck, forOrder?: string): void;
  // The load and the trip as the desk is told them.
  order(): Order;
  save(): SavedLoad;
  // Goes back to a saved load, such as the visitor's own once a replay is over.
  restore(saved: SavedLoad): void;
}

const measuredOf = ({ label, size: { l, h, w }, weight }: LoadItem): Measured => (
  { name: label, length_in: l, width_in: w, height_in: h, weight_lb: weight }
);

// The things on the list as names with counts, in the order they were first named.
function wantedOf(items: readonly LoadItem[]): Wanted {
  const named = new Map<string, number>();
  const measured = new Map<string, Measured & { count: number }>();
  for (const item of items) {
    if (isKind(item.kind)) {
      named.set(item.kind, (named.get(item.kind) ?? 0) + 1);
    } else {
      const thing = measuredOf(item);
      const key = JSON.stringify(thing);
      measured.set(key, { ...thing, count: (measured.get(key)?.count ?? 0) + 1 });
    }
  }
  return { items: [...named].map(([item, count]) => ({ item, count })), custom: [...measured.values()] };
}

// Uids such as `sofa-1`. A number is never given twice, so a new sofa is not taken for the one that just left.
function uidMaker(taken: readonly LoadItem[] = []) {
  const last = new Map<string, number>();
  for (const { uid } of taken) {
    const [, name, number] = /^(.+)-(\d+)$/.exec(uid)!;
    last.set(name, Math.max(last.get(name) ?? 0, Number(number)));
  }
  return (kind: string) => {
    const number = (last.get(kind) ?? 0) + 1;
    last.set(kind, number);
    return `${kind}-${number}`;
  };
}

// The saved thing as an item, or null for anything else: storage is the visitor's to edit, so it is read as a
// stranger's.
function savedItem(saved: unknown): LoadItem | null {
  if (!isRecord(saved) || typeof saved.uid !== 'string' || !/^[a-z_]{1,40}-\d{1,6}$/.test(saved.uid)) {
    return null;
  }
  const uid = saved.uid;
  try {
    const custom = saved.kind === undefined ? [{ ...readMeasured(saved), count: 1 }] : [];
    const items = typeof saved.kind === 'string' && isKind(saved.kind) ? [{ item: saved.kind, count: 1 }] : [];
    return itemsFor({ items, custom }, () => uid)[0] ?? null;
  } catch {
    return null;
  }
}

function savedTrip(saved: unknown): Trip {
  const fields = isRecord(saved) ? saved : {};
  // Each part is read alone, so one that went bad, such as a day that has passed, does not lose the others.
  return Object.entries(fields).reduce((trip, [key, value]) => {
    try {
      return { ...trip, ...readTrip({ [key]: value }, Date.now()).change };
    } catch {
      return trip;
    }
  }, NO_TRIP);
}

// The page only shows a hold, and the desk knows it by its number, so its words are kept short and that is all.
function savedHold(saved: unknown): HeldTruck | null {
  const { number, date, window } = isRecord(saved) ? saved : {};
  const short = (value: unknown): value is string => typeof value === 'string' && value.length <= 20;
  return short(number) && short(date) && short(window) ? { number, date, window } : null;
}

function readSaved(saved: unknown) {
  const fields = isRecord(saved) ? saved : {};
  const items = new Map((Array.isArray(fields.items) ? fields.items : []).slice(0, MOST_ITEMS)
    .flatMap((entry) => savedItem(entry) ?? []).map((item) => [item.uid, item]));
  const percent = Number.isInteger(fields.discountPercent) ? Number(fields.discountPercent) : 0;
  return {
    session: typeof fields.session === 'string' && /^[\w-]{20,64}$/.test(fields.session) ? fields.session : null,
    items: [...items.values()],
    trip: savedTrip(fields.trip),
    discountPercent: percent >= 0 && percent <= MAX_DISCOUNT ? percent : 0,
    hold: savedHold(fields.hold),
  };
}

function savedOf(session: string, { items, trip, discountPercent, hold }: LoadState): SavedLoad {
  const { from, to, date, stairsFrom, stairsTo } = trip;
  return {
    session,
    items: items.map((item) => (
      isKind(item.kind) ? { uid: item.uid, kind: item.kind } : { uid: item.uid, ...measuredOf(item) }
    )),
    trip: {
      ...(from && { from }), ...(to && { to }), ...(date && { date }), stairs_from: stairsFrom, stairs_to: stairsTo,
    },
    discountPercent,
    ...(hold && { hold }),
  };
}

type Moved = Pick<LoadState, 'items' | 'trip'>;

const orderIn = ({ items, trip }: Moved) => orderOf(wantedOf(items), trip);
const keyIn = (moved: Moved) => orderKey(orderIn(moved));

// What was given for one load and no other: the dispatcher approved a discount for the load the dispatcher saw, and the
// desk holds a truck for the load it was booked with. Both count again when the visitor comes back to it.
interface Given {
  discount: { percent: number; for: string };
  truck: { hold: HeldTruck | null; for: string };
}

function givenWith({ discountPercent, hold, ...moved }: ReturnType<typeof readSaved>): Given {
  const key = keyIn(moved);
  return { discount: { percent: discountPercent, for: key }, truck: { hold, for: key } };
}

function priced(parts: Omit<LoadState, 'quote' | 'discountPercent' | 'hold'>, { discount, truck }: Given): LoadState {
  const key = keyIn(parts);
  const discountPercent = key === discount.for ? discount.percent : 0;
  const hold = key === truck.for && parts.trip.date === truck.hold?.date ? truck.hold : null;
  return { ...parts, discountPercent, hold, quote: priceLoad(parts.plan, parts.trip, { discountPercent }) };
}

export function createLoadStore(saved?: SavedLoad): LoadStore {
  const start = readSaved(saved);
  const { items: loaded, trip: planned } = start;
  const session = start.session ?? crypto.randomUUID();
  const nextUid = uidMaker(loaded);
  const listeners = new Set<() => void>();
  let given = givenWith(start);
  let state = priced({ items: loaded, trip: planned, plan: packLoad(loaded), ghost: null, version: 0 }, given);

  const change = (parts: Partial<Pick<LoadState, 'items' | 'trip' | 'ghost'>>) => {
    // A new load leaves no room for a thing drawn beside the old one.
    const packed = parts.items && { plan: packLoad(parts.items, { previous: state.plan }), ghost: null };
    state = priced({ ...state, ...parts, ...packed, version: state.version + 1 }, given);
    listeners.forEach((listener) => listener());
  };

  return {
    session,
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(wanted) {
      const count = state.items.length + countOf(wanted);
      if (count > MOST_ITEMS) {
        throw new Error(`That makes ${count} things, and one move takes ${MOST_ITEMS} at most.`);
      }
      const added = itemsFor(wanted, nextUid);
      if (added.length > 0) {
        change({ items: [...state.items, ...added] });
      }
      return added;
    },
    remove(uids) {
      const gone = state.items.filter(({ uid }) => uids.includes(uid));
      if (gone.length > 0) {
        change({ items: state.items.filter((item) => !gone.includes(item)) });
      }
      return gone;
    },
    clear: () => change({ items: [] }),
    setTrip: (trip) => change({ trip: { ...state.trip, ...trip } }),
    setGhost: (ghost) => change({ ghost }),
    setDiscount(percent, forOrder = keyIn(state)) {
      given = { ...given, discount: { percent, for: forOrder } };
      change({});
    },
    setHold(hold, forOrder = keyIn(state)) {
      given = { ...given, truck: { hold, for: forOrder } };
      change(forOrder === keyIn(state) ? { trip: { ...state.trip, date: hold.date } } : {});
    },
    order: () => orderIn(state),
    save: () => savedOf(session, state),
    restore(kept) {
      const back = readSaved(kept);
      given = givenWith(back);
      change({ items: back.items, trip: back.trip });
    },
  };
}
