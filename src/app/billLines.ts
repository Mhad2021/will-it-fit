// The load as a dispatcher writes it on a bill of lading: one line per kind of thing, in loading order, with how many
// there are and what they weigh together. Each line keeps the uids behind it, so pointing at a line on the bill
// outlines those things in the truck, and the other way round.

import type { LoadItem, LoadPlan } from '../engine/contract.ts';

export interface BillLine {
  key: string;
  label: string;
  count: number;
  weight: number;
  uids: string[];
  // How many of them stay on the curb, since no truck takes them beside the rest.
  leftOut: number;
}

export function billLines(plan: LoadPlan): BillLine[] {
  const lines = new Map<string, BillLine>();
  const write = (item: LoadItem, left: boolean) => {
    const key = `${item.kind}:${item.label}`;
    const line = lines.get(key) ?? { key, label: item.label, count: 0, weight: 0, uids: [], leftOut: 0 };
    line.count += 1;
    line.weight += item.weight;
    line.uids.push(item.uid);
    line.leftOut += left ? 1 : 0;
    lines.set(key, line);
  };
  const loaded = [...plan.placements].sort((one, other) => one.order - other.order);
  loaded.forEach(({ item }) => write(item, false));
  plan.leftOut.forEach((item) => write(item, true));
  return [...lines.values()];
}

const POUNDS = new Intl.NumberFormat('en-US');

export const pounds = (weight: number): string => `${POUNDS.format(Math.round(weight))} lb`;

// A day of the bill, such as `Sat, Dec 26`, read as the calendar day it names in every time zone.
export function dayText(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(day.getTime()) ? date
    : day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
