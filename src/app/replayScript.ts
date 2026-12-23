// What is said in the replay: five questions of someone moving from Dallas to Austin. Each answer of the scripted
// model is written from the load as it stands at that moment, so its numbers are the packer's and the rate card's.

import type { LoadPlan } from '../engine/contract.ts';
import { dollars } from '../engine/quote.ts';
import type { LoadStore } from '../engine/store.ts';
import { dayText } from './billLines.ts';
import type { Scene } from './replayClient.ts';

// The Saturday that comes next, at least three days ahead, as YYYY-MM-DD.
export function nextSaturday(now: Date): string {
  const day = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 3));
  day.setUTCDate(day.getUTCDate() + ((6 - day.getUTCDay() + 7) % 7));
  return day.toISOString().slice(0, 10);
}

// Which part of the truck a thing stands in, for the answer about the picture.
function partOf({ placements, truck }: LoadPlan, kind: string): string {
  const placement = placements.find(({ item }) => item.kind === kind);
  const middle = placement ? (placement.at.x + placement.size.x / 2) / truck.inside.length : 0;
  return ['up by the cab', 'in the middle', 'near the door'][Math.min(2, Math.floor(middle * 3))];
}

function whereTheyStand(plan: LoadPlan): string {
  const [motorcycle, fridge] = [partOf(plan, 'motorcycle'), partOf(plan, 'fridge')];
  return motorcycle === fridge ? `The motorcycle and the fridge both stand ${fridge}`
    : `The motorcycle stands ${motorcycle} and the fridge ${fridge}`;
}

const HOME = [
  { item: 'king_bed', count: 1 }, { item: 'sectional', count: 1 }, { item: 'tv', count: 1 },
  { item: 'upright_piano', count: 1 }, { item: 'fridge', count: 1 }, { item: 'washer_dryer', count: 1 },
  { item: 'small_box', count: 10 }, { item: 'medium_box', count: 16 }, { item: 'large_box', count: 8 },
];
const ASSUMED = [
  { item: 'dresser', count: 1 }, { item: 'nightstand', count: 2 }, { item: 'dining_set', count: 1 },
  { item: 'coffee_table', count: 1 },
];

export function replayScenes(store: LoadStore, now: Date): Scene[] {
  const saturday = nextSaturday(now);
  const load = () => store.get();
  const full = () => `${Math.round(load().plan.fill * 100)}% full`;
  const total = () => dollars(load().quote.totalCents);
  return [
    {
      question: 'I’m moving a 2 bedroom from Dallas to Austin on Saturday. King bed, a sectional, 65 inch TV, an upright '
        + 'piano, fridge, washer and dryer, about 34 boxes.',
      steps: [
        () => ({ calls: [
          { name: 'set_trip', arguments: { from: 'Dallas, TX', to: 'Austin, TX', date: saturday } },
          { name: 'add_items', arguments: { items: [...HOME, ...ASSUMED] } },
        ] }),
        () => ({ text: `It all goes in a ${load().plan.truck.name}, ${full()}, for ${total()}. I also counted a `
          + 'dresser, two nightstands, a coffee table and a dining set. Tell me what to take off.' }),
      ],
    },
    {
      question: 'Will my motorcycle fit too?',
      steps: [
        () => ({ calls: [{ name: 'check_fit', arguments: { item: 'motorcycle' } }] }),
        () => {
          const { ghost, plan } = load();
          return { text: ghost?.fits ? `Yes, it fits this ${plan.truck.name}. The green outline is where it would stand. `
            + 'Want it on?' : `Not in this ${plan.truck.name}. It needs the ${ghost?.needs ?? 26} ft one.` };
        },
      ],
    },
    {
      question: 'Yes, put it on. How does it look in there?',
      steps: [
        () => ({ calls: [
          { name: 'add_items', arguments: { items: [{ item: 'motorcycle', count: 1 }] } },
          { name: 'look_at_truck', arguments: { view: 'side' } },
        ] }),
        (pictured) => ({ text: `${whereTheyStand(load().plan)}. The truck is ${full()}.`
          + (pictured ? ' This is the picture I got:' : '') }),
      ],
    },
    {
      question: 'Another mover is cheaper. Can you do 10% off?',
      steps: [
        () => ({ calls: [{ name: 'ask_for_discount',
          arguments: { percent: 10, reason: 'Another mover quoted less for the same day.' } }] }),
        () => ({ text: 'I can ask, but only the dispatcher can agree. The request is on their phone now.' }),
      ],
    },
    {
      question: 'OK. Hold Saturday morning for me.',
      steps: [
        () => ({ text: 'Booking needs your own click, so check the card first.', calls: [
          { name: 'hold_truck', arguments: { date: saturday, window: 'morning' } },
        ] }),
        // The last answer depends on the visitor's own click.
        () => ({ text: load().hold ? `The truck is held for ${dayText(saturday)}, in the morning, at ${total()}. The number `
          + 'is on your bill.' : 'You declined, so nothing is booked. The load and the price stay on your bill.' }),
      ],
    },
  ];
}
