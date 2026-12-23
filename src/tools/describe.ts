// The load in words, for a model that receives no pictures and for the short results of the tools. Every result is read
// by the visitor's own account, which pays for each word, so each one says what changed and what a next answer needs.

import type { LoadItem, LoadPlan, Placement, Turn } from '../engine/contract.ts';
import { roomLeft } from '../engine/fit.ts';
import { dollars } from '../engine/quote.ts';
import type { LoadState } from '../engine/store.ts';

// About the depth of the tiers a crew builds, in inches.
const TIER_INCHES = 40;

const STANCE: Record<Turn, string> = {
  flat: '',
  flatTurned: '',
  onEnd: ' on end',
  onEndTurned: ' on end',
  onSide: ' on its side',
  onSideTurned: ' on its side',
};

export function counted(names: readonly string[]): string {
  const counts = new Map<string, number>();
  names.forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1));
  return [...counts].map(([name, count]) => `${count} × ${name}`).join(', ');
}

export const countLabels = (items: readonly LoadItem[]) => counted(items.map(({ label }) => label));
export const percent = (share: number) => `${Math.round(share * 100)}%`;

const sideOf = (plan: LoadPlan, { at, size }: Placement) => {
  const middle = at.z + size.z / 2;
  const third = plan.truck.inside.width / 3;
  return middle < third ? 'on the driver\'s side' : middle > 2 * third ? 'on the passenger\'s side' : 'in the middle';
};

export function describePlace(plan: LoadPlan, placement: Placement): string {
  const { item, at, turn } = placement;
  const height = at.y === 0 ? 'on the floor' : `${Math.round(at.y)} inches up`;
  const depth = `${Math.round(at.x)} inches from the cab wall`;
  return `${item.label} stands${STANCE[turn]} ${height}, ${depth}, ${sideOf(plan, placement)}.`;
}

function describeTier(plan: LoadPlan, from: number, to: number): string {
  // A long thing is told where it begins.
  const inTier = plan.placements.filter(({ at }) => at.x >= from && at.x < to);
  const names = (placements: Placement[]) => (
    counted(placements.map(({ item, turn }) => `${item.label}${STANCE[turn]}`)) || 'nothing'
  );
  const floor = inTier.filter(({ at }) => at.y === 0);
  const above = inTier.filter(({ at }) => at.y > 0);
  const top = above.length > 0 ? `; on top ${names(above)}` : '';
  return `${Math.round(from)} to ${Math.round(to)} in: on the floor ${names(floor)}${top}.`;
}

export function describeCurb({ leftOut }: LoadPlan): string {
  return leftOut.length === 0 ? ''
    : `Left on the curb, since no truck takes it beside the rest: ${countLabels(leftOut)}.`;
}

// The load tier by tier, from the cab to the door.
export function describeLoad(plan: LoadPlan): string {
  const { truck, reach, fill, placements } = plan;
  if (placements.length === 0) {
    return `The ${truck.name} is empty.`;
  }
  const tiers = Math.max(1, Math.round(reach / TIER_INCHES));
  const lines = Array.from({ length: tiers }, (_, i) => describeTier(plan, i * reach / tiers, (i + 1) * reach / tiers));
  return [
    `A ${truck.name}, ${percent(fill)} full, loaded ${Math.round(reach)} of ${truck.inside.length} inches deep.`,
    'From the cab wall to the door:', ...lines, describeCurb(plan),
  ].filter((line) => line !== '').join('\n');
}

export function describePrice({ quote, trip }: LoadState): string {
  const discount = quote.discountPercent > 0 ? `, with ${quote.discountPercent}% off` : '';
  return quote.miles === null
    ? `${dollars(quote.totalCents)} for the loading alone${discount}. The distance is missing: set both cities.`
    : `${dollars(quote.totalCents)}${discount}, ${trip.from} to ${trip.to}.`;
}

// What a tool that changed the load says of it: the truck, how full it is, the curb, the price and the room left.
export function describeState(state: LoadState): string {
  const { plan } = state;
  if (plan.placements.length + plan.leftOut.length === 0) {
    return 'The truck is empty.';
  }
  return [
    `${plan.truck.name}, ${percent(plan.fill)} full.`, describeCurb(plan), `Total ${describePrice(state)}`,
    `Room for about ${roomLeft(plan)} more medium boxes.`,
  ].filter((line) => line !== '').join(' ');
}
