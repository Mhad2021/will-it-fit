// Where a move goes and when, as a model, a page or another app writes it, and the order it makes with the load: all
// the server is ever told. An order holds no price.

import { cityLabel, findCity } from './cities.ts';
import type { Trip } from './contract.ts';
import { readNumber, readWanted } from './wanted.ts';
import type { Wanted } from './wanted.ts';

export const MOST_FLIGHTS = 20;
// How far ahead a truck can be booked.
const MOST_DAYS_AHEAD = 365;
const DAY_MS = 86_400_000;

export interface Order extends Wanted {
  from: string | null;
  to: string | null;
  date: string | null;
  stairs_from: number;
  stairs_to: number;
}

const FLIGHTS = { type: 'integer', minimum: 0, maximum: MOST_FLIGHTS };

export const TRIP_SCHEMA = {
  from: { type: 'string', description: 'The city it leaves, such as "Dallas, TX".' },
  to: { type: 'string', description: 'The city it goes to, such as "Austin, TX".' },
  date: { type: 'string', description: 'The day of the move, as YYYY-MM-DD.' },
  stairs_from: { ...FLIGHTS, description: 'Flights of stairs at the old address. 0 with an elevator.' },
  stairs_to: { ...FLIGHTS, description: 'Flights of stairs at the new address.' },
};
export const TRIP_FIELDS = Object.keys(TRIP_SCHEMA);

export interface ReadTrip {
  change: Partial<Trip>;
  // What was understood of a name that could mean several cities.
  notes: string[];
}

function readCity(value: unknown, name: string, notes: string[]): string {
  const match = typeof value === 'string' && value.length <= 80 ? findCity(value) : null;
  if (!match) {
    const given = JSON.stringify(value)?.slice(0, 80);
    throw new Error(`\`${name}\` is a large US city, such as "Dallas, TX". ${given} is not in the list: give the `
      + 'nearest large city in its place, and tell the visitor which one you took.');
  }
  const label = cityLabel(match.city);
  if (match.guessed || match.others.length > 0) {
    const others = match.others.length > 0 ? `, not ${match.others.map(cityLabel).join(' or ')}` : '';
    notes.push(`Took ${String(value)} as ${label}${others}.`);
  }
  return label;
}

export const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

function readDate(value: unknown, now: number): string {
  const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  // The 31st of February parses as a day of March in some engines, so the day is written back and compared.
  const real = !Number.isNaN(time) && dayOf(time) === value;
  // The visitor's today may still be yesterday in UTC.
  if (!real || time < now - 2 * DAY_MS || time > now + MOST_DAYS_AHEAD * DAY_MS) {
    throw new Error(`\`date\` is a day from today, ${dayOf(now)}, to a year ahead, as YYYY-MM-DD. It was `
      + `${JSON.stringify(value)}.`);
  }
  return value as string;
}

// The parts of a trip a call gives. What it leaves out stays as it is.
export function readTrip(args: Record<string, unknown>, now: number): ReadTrip {
  const notes: string[] = [];
  const change: Partial<Trip> = {};
  const given = (key: string) => args[key] !== undefined && args[key] !== null;
  const flights = (key: string) => readNumber(args[key], key, { least: 0, most: MOST_FLIGHTS, whole: true });
  if (given('from')) {
    change.from = readCity(args.from, 'from', notes);
  }
  if (given('to')) {
    change.to = readCity(args.to, 'to', notes);
  }
  if (given('date')) {
    change.date = readDate(args.date, now);
  }
  if (given('stairs_from')) {
    change.stairsFrom = flights('stairs_from');
  }
  if (given('stairs_to')) {
    change.stairsTo = flights('stairs_to');
  }
  return { change, notes };
}

export const tripOf = ({ from, to, date, stairs_from, stairs_to }: Order): Trip => (
  { from, to, date, stairsFrom: stairs_from, stairsTo: stairs_to }
);

export const orderOf = ({ items, custom }: Wanted, { from, to, date, stairsFrom, stairsTo }: Trip): Order => (
  { items, custom, from, to, date, stairs_from: stairsFrom, stairs_to: stairsTo }
);

export interface ReadOrder {
  order: Order;
  unknown: string[];
  notes: string[];
}

// A whole order from outside, and the names in it that mean nothing the catalog knows.
export function readOrder(args: Record<string, unknown>, now: number): ReadOrder {
  const { wanted, unknown } = readWanted(args);
  const { change, notes } = readTrip(args, now);
  const trip = { from: null, to: null, date: null, stairsFrom: 0, stairsTo: 0, ...change };
  return { order: orderOf(wanted, trip), unknown, notes };
}

// The same text for the same load and trip, whatever order its things are named in. A dispatcher's approval is for the
// load the dispatcher saw, and this is how the page and the server know that load again. The date is no part of it,
// since the price does not depend on it.
export function orderKey({ items, custom, from, to, stairs_from, stairs_to }: Order): string {
  const lines = [
    ...items.map(({ item, count }) => JSON.stringify([item, count])),
    ...custom.map(({ name, length_in, width_in, height_in, weight_lb, count }) => (
      JSON.stringify([name, length_in, width_in, height_in, weight_lb, count])
    )),
  ].sort();
  return JSON.stringify([lines, from, to, stairs_from, stairs_to]);
}
