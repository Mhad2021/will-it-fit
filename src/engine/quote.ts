// The price of a load, from the example rate card (rateCard.ts). A local move pays the crew and the truck by the hour,
// a long distance one pays by cubic feet and miles, and both pay for stairs and for the things that take extra hands.
// Without both cities only the loading is priced. The page shows this price as a preview and the server works it out
// again with this same function, so it reads nothing but the load, the trip and an approved discount.

import { findCity, roadMiles } from './cities.ts';
import type { LoadPlan, Quote, QuoteLine, Trip } from './contract.ts';
import { EXAMPLE_RATES as RATES } from './rateCard.ts';

// What a dispatcher may take off at most, in percent.
export const MAX_DISCOUNT = 25;

export const NO_TRIP: Trip = { from: null, to: null, date: null, stairsFrom: 0, stairsTo: 0 };

export const dollars = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const some = (count: number, thing: string) => `${count.toLocaleString('en-US')} ${thing}${count === 1 ? '' : 's'}`;

function milesOf({ from, to }: Trip): number | null {
  const start = from === null ? null : findCity(from);
  const end = to === null ? null : findCity(to);
  return start && end ? roadMiles(start.city, end.city) : null;
}

const isHeavy = ({ item }: LoadPlan['placements'][number]) => item.weight > RATES.heavyOverPounds;

function crewFor(plan: LoadPlan, cuFt: number): number {
  const { movers } = RATES.crews.find(({ upToCuFt }) => cuFt <= upToCuFt)!;
  return plan.placements.some(isHeavy) ? Math.max(movers, RATES.heavyCrew) : movers;
}

// The crew's hours, to the next half hour. Loading alone is half of the work.
function hoursFor(cuFt: number, crew: number, miles: number | null): number {
  const carrying = cuFt / (RATES.cuFtPerMoverHour * crew);
  const local = miles !== null && miles <= RATES.localMiles;
  const hours = miles === null ? carrying / 2 : carrying + (local ? miles / RATES.milesPerHour : 0);
  return Math.max(RATES.minimumHours, Math.ceil(hours * 2) / 2);
}

function byTheHour(crew: number, hours: number, miles: number | null): QuoteLine {
  const label = miles === null ? 'Loading' : 'Local move';
  const way = miles === null ? '' : `, ${some(miles, 'mile')}`;
  const detail = `${crew} movers and a truck for ${some(hours, 'hour')}${way}`;
  return { label, detail, cents: Math.round(hours * (crew * RATES.moverHour + RATES.truckHour)) };
}

function byTheMile(cuFt: number, miles: number): QuoteLine {
  const billed = Math.max(cuFt, RATES.longDistanceMinimumCuFt);
  const rate = Math.round(RATES.longDistancePerCuFt + RATES.longDistancePerCuFtPer100Miles * miles / 100);
  const least = billed > cuFt ? ', the least we bill' : '';
  return {
    label: 'Long distance move',
    detail: `${some(miles, 'mile')}, ${billed.toLocaleString('en-US')} cu ft at ${dollars(rate)}${least}`,
    cents: billed * rate,
  };
}

function extras(plan: LoadPlan, { stairsFrom, stairsTo }: Trip, cuFt: number): QuoteLine[] {
  const flights = stairsFrom + stairsTo;
  const climbed = flights * cuFt * RATES.stairsPerCuFtPerFlight;
  const heavy = plan.placements.filter(isHeavy).map(({ item: { label, weight } }) => ({
    label: 'Heavy item', detail: `${label}, ${some(weight, 'pound')}`, cents: Math.round(weight * RATES.heavyPerPound),
  }));
  return [...(flights > 0 ? [{ label: 'Stairs', detail: some(flights, 'flight'), cents: climbed }] : []), ...heavy];
}

function discountLine(lines: QuoteLine[], percent: number): QuoteLine[] {
  const off = Math.round(lines.reduce((sum, { cents }) => sum + cents, 0) * percent / 100);
  return percent === 0 ? [] : [
    { label: 'Discount', detail: `${percent}% off, approved by the dispatcher`, cents: -off },
  ];
}

export interface PriceOptions {
  // Approved by the dispatcher, from 0 to `MAX_DISCOUNT`.
  discountPercent?: number;
}

export function priceLoad(plan: LoadPlan, trip: Trip, { discountPercent = 0 }: PriceOptions = {}): Quote {
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > MAX_DISCOUNT) {
    throw new RangeError(`A discount is a whole number of percent from 0 to ${MAX_DISCOUNT}, not ${discountPercent}`);
  }
  const cuFt = Math.round(plan.usedCuFt);
  const miles = milesOf(trip);
  const shared = { truck: plan.truck.id, cuFt, weight: Math.round(plan.weight), miles, discountPercent };
  if (plan.placements.length === 0) {
    return { ...shared, crew: 0, hours: 0, lines: [], totalCents: 0 };
  }
  const crew = crewFor(plan, cuFt);
  const hours = hoursFor(cuFt, crew, miles);
  const move = miles !== null && miles > RATES.localMiles ? byTheMile(cuFt, miles) : byTheHour(crew, hours, miles);
  const full = [move, ...extras(plan, trip, cuFt)];
  const lines = [...full, ...discountLine(full, discountPercent)];
  return { ...shared, crew, hours, lines, totalCents: lines.reduce((sum, { cents }) => sum + cents, 0) };
}
