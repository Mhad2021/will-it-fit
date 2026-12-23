// Where things stand on the curb: what waits to be loaded, and what stays behind. They stand as they would in front of
// a house on moving day: the tall things out past the rear of the truck, mattresses in one pile, boxes in stacks, all
// of it clear of the open side.

import type { LoadItem } from '../engine/contract.ts';
import { hash } from './labelSheet.ts';
import { NEAR, STEP } from './street.ts';

export interface CurbSpot {
  uid: string;
  // The middle of its foot.
  x: number;
  y: number;
  z: number;
  // Radians it stands askew.
  yaw: number;
}

interface Pile {
  items: LoadItem[];
  l: number;
  w: number;
  h: number;
}

const GAP = 4.5;
const FRONT = NEAR - 7;
const BACK = 25;
const STACK = 50;

// Things that stand on one another: boxes on boxes of their kind, a bed's flat parts on each other. The items come with
// the one that leaves last first, so in each pile whatever leaves next is on top.
function piles(items: LoadItem[]): Pile[] {
  const open = new Map<string, Pile>();
  const all: Pile[] = [];
  for (const item of items) {
    const { l, h, w } = item.size;
    const flat = item.group === 'mattress';
    const key = flat ? 'beds' : item.group === 'box' && item.kind !== 'suitcase' ? item.kind : null;
    const pile = key === null ? undefined : open.get(key);
    if (pile && pile.h + h <= (flat ? 44 : STACK) && (!flat || l * w < pile.l * pile.w * 1.2)) {
      pile.items.push(item);
      Object.assign(pile, { l: Math.max(pile.l, l), w: Math.max(pile.w, w), h: pile.h + h });
    } else {
      const next = { items: [item], l, w, h };
      all.push(next);
      if (key !== null) {
        open.set(key, next);
      }
    }
  }
  return all;
}

export interface CurbArea {
  // From the far end behind the ramp to the last place by the curb across from the cab.
  left: number;
  right: number;
}

// The camera looks across the curb toward the cab, so what stands nearer to it is seen further to the right. The things
// on the lawn keep further back, or the page's panel would cover them.
const SLANT = 0.74;

// Finds a place for each item, in columns from the rear end of the curb toward the cab, the tall ones first. What finds
// no room is left out of the answer. Items that are to leave come in reverse of the order they leave in.
export function curbSpots(items: LoadItem[], { left, right }: CurbArea): Map<string, CurbSpot> {
  const spots = new Map<string, CurbSpot>();
  let [x, wide, z] = [left, 0, FRONT];
  const waiting = piles(items).sort((a, b) => b.h - a.h || b.l - a.l);
  while (waiting.length > 0) {
    // The next that still fits in this column, or the first of the next column.
    const at = waiting.findIndex((pile) => z - pile.w >= BACK && (wide === 0 || pile.l <= wide + 14));
    if (at < 0) {
      if (wide === 0) {
        break;
      }
      [x, wide, z] = [x + wide + GAP, 0, FRONT];
      continue;
    }
    const [pile] = waiting.splice(at, 1);
    if (x + pile.l > right - Math.max(0, z - BACK - 20) * SLANT) {
      continue;
    }
    wide = Math.max(wide, pile.l);
    let y = STEP + 0.4;
    pile.items.forEach((item, level) => {
      const dice = hash(item.uid);
      const loose = pile.items.length > 1 ? 1 : 0.5;
      spots.set(item.uid, {
        uid: item.uid, x: x + pile.l / 2 + (((dice >> 4) % 5) - 2) * 0.25 * (level > 0 ? 1 : 0), y, z: z - pile.w / 2,
        yaw: (((dice % 9) - 4) / 4) * 0.05 * loose,
      });
      y += item.size.h;
    });
    z -= pile.w + GAP;
  }
  return spots;
}
