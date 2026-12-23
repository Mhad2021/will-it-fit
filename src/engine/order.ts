// The order a crew can load a plan in. An item goes in after everything beneath it and after everything between it and
// the cab, since it is carried in from the door at the height it ends up at.

import type { Standing } from './load.ts';

const crosses = (from: number, size: number, start: number, other: number) => (
  from < start + other && start < from + size
);

// Whether `a` must stand before `b` goes in.
export function goesBefore(a: Standing, b: Standing): boolean {
  const { at: p, shape: { size: s } } = a;
  const { at: q, shape: { size: t } } = b;
  if (!crosses(p.z, s.z, q.z, t.z)) {
    return false;
  }
  const beneath = p.y + s.y <= q.y && crosses(p.x, s.x, q.x, t.x);
  const behind = p.x + s.x <= q.x && crosses(p.y, s.y, q.y, t.y);
  return beneath || behind;
}

// From the cab to the door and from the floor to the roof, as far as `goesBefore` allows. Null when the items wait for
// each other in a circle, which a few items that hang over their supports can bring about.
export function loadingOrder(standing: readonly Standing[]): Standing[] | null {
  const items = [...standing].sort((a, b) => a.at.x - b.at.x || a.at.y - b.at.y || a.at.z - b.at.z);
  const waitsFor = items.map((item) => items.filter((other) => goesBefore(other, item)).length);
  const order: Standing[] = [];
  while (order.length < items.length) {
    const next = waitsFor.indexOf(0);
    if (next < 0) {
      return null;
    }
    waitsFor[next] = -1;
    order.push(items[next]);
    items.forEach((item, i) => {
      if (waitsFor[i] > 0 && goesBefore(items[next], item)) {
        waitsFor[i] -= 1;
      }
    });
  }
  return order;
}
