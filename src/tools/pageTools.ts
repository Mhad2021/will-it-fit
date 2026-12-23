// The tools the visitor's own model calls on this page. They change the load in the store, read it back in words or as
// a picture, and take the visitor's booking to the desk. None of them takes a price, and the two that bind anyone wait
// for a person: the visitor approves `hold_truck` on a card, and the dispatcher decides `ask_for_discount`
// (approval.ts).

import type {
  ToolAnnotations, ToolCallOptions, ToolDefinition, ToolResultPart, ToolSource,
} from '@tensorpass/aiconnect';
import type { Desk } from '../desk/desk.ts';
import { DISCOUNT_TOOL, readDiscount, WINDOWS } from '../desk/office.ts';
import { TRUCKS } from '../engine/catalog.ts';
import type { Ghost, LoadItem, TruckView, ViewAngle } from '../engine/contract.ts';
import { ghostFor, isFree, missOf } from '../engine/fit.ts';
import { dollars, MAX_DISCOUNT } from '../engine/quote.ts';
import type { LoadStore } from '../engine/store.ts';
import { orderKey, readTrip, TRIP_SCHEMA } from '../engine/trip.ts';
import {
  crateOf, isRecord, itemsFor, listOf, MEASURED_SCHEMA, MOST_OF_ONE, readMeasured, readWanted, WANTED_SCHEMA,
} from '../engine/wanted.ts';
import { closeNames, labelOf, matchName } from '../engine/words.ts';
import { countLabels, describeLoad, describePlace, describePrice, describeState, percent } from './describe.ts';
import { objectSchema, onlyKnown, readChoice, readCount, readText } from './toolArguments.ts';
import type { Args } from './toolArguments.ts';

export type ToolView = Pick<TruckView, 'snapshot' | 'look' | 'point'>;

export interface PageParts {
  store: LoadStore;
  // Null on a page that draws no 3D truck.
  view: ToolView | null;
  desk: Desk;
}

type Result = string | ToolResultPart[];
type Run = (args: Args, options: ToolCallOptions) => Result | Promise<Result>;
interface Tool {
  definition: ToolDefinition;
  run: Run;
}

const VIEWS: Record<ViewAngle, string> = {
  home: 'from behind, over the passenger\'s side',
  rear: 'straight in through the rear door',
  side: 'from the passenger\'s side with its wall open',
  top: 'from above with no roof',
  close: 'close on the last things loaded',
};
const ANGLES = Object.keys(VIEWS) as ViewAngle[];

const CHANGES: ToolAnnotations = {
  readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false,
};
const READS: ToolAnnotations = { ...CHANGES, readOnlyHint: true, idempotentHint: true };

const NAME_LENGTH = 60;
const NAME = {
  type: 'string', description: 'A name from `add_items`, or the name a custom thing was given.',
};
const REASON = {
  type: 'string', description: 'Why, in the visitor\'s words. The dispatcher reads it.',
};

const held = (items: readonly LoadItem[]) => `It holds: ${countLabels(items) || 'nothing'}.`;

// What a change did to the truck, the discount and a hold, before the state of the load.
function changed(store: LoadStore, change: () => string): string {
  const before = store.get();
  const said = change();
  const after = store.get();
  const { truck } = after.plan;
  const grew = truck.id !== before.plan.truck.id && after.items.length > 0
    ? ` Now in the ${truck.name}, from the ${before.plan.truck.name}.` : '';
  const lapsed = before.discountPercent > 0 && after.discountPercent === 0
    ? ` The ${before.discountPercent}% discount was for the load before this change.` : '';
  const other = before.hold && !after.hold
    ? ` The truck held as ${before.hold.number} is for the move before this change. Offer to hold one for this move.` : '';
  return `${said}${grew} ${describeState(after)}${lapsed}${other}`;
}

function addItems({ store }: PageParts): Tool {
  return {
    definition: {
      name: 'add_items',
      title: 'Load things',
      description: 'Load things into the truck. Send everything the visitor named in one call, a whole home if need '
        + 'be. The truck packs itself again, takes a larger size when it has to, and the result gives the new total.',
      annotations: CHANGES,
      inputSchema: objectSchema(WANTED_SCHEMA),
    },
    run: (args) => {
      const { wanted, taken, unknown } = readWanted(args);
      const missed = unknown.length > 0
        ? ` Not loaded: ${unknown.join('; ')}. The rest is on, so send only these again.` : '';
      if (wanted.items.length + wanted.custom.length === 0) {
        throw new Error(unknown.length > 0 ? `Nothing was loaded. ${unknown.join('; ')}.`
          : '`items` or `custom` names at least one thing to load.');
      }
      return changed(store, () => {
        const { length } = store.add(wanted);
        const corrected = taken.length > 0 ? ` Took ${taken.join(', ')}.` : '';
        return `Loaded ${length} thing${length === 1 ? '' : 's'}.${corrected}${missed}`;
      });
    },
  };
}

// The things in the truck a name means, the last ones named first: one kind, the parts of a set, or a custom thing.
function meantBy(items: readonly LoadItem[], name: string, count: number): LoadItem[] {
  const latest = [...items].reverse();
  const said = name.toLowerCase();
  const custom = latest.filter(({ kind, label }) => kind === 'custom' && label.toLowerCase() === said);
  if (custom.length > 0) {
    return custom.slice(0, count);
  }
  const known = matchName(name);
  const parts = known === null ? [] : itemsFor({ items: [{ item: known, count }], custom: [] }, (kind) => kind);
  return parts.flatMap(({ kind }) => {
    const i = latest.findIndex((item) => item.kind === kind);
    return i < 0 ? [] : latest.splice(i, 1);
  });
}

function removeItems({ store }: PageParts): Tool {
  const count = { type: 'integer', minimum: 1, maximum: MOST_OF_ONE };
  const entry = objectSchema({ item: NAME, count }, ['item', 'count']);
  return {
    definition: {
      name: 'remove_items',
      title: 'Take things off',
      description: 'Take things off the truck, or empty it with `everything`. To replace a thing, remove it and add '
        + 'the other.',
      annotations: { ...CHANGES, destructiveHint: true },
      inputSchema: objectSchema({
        items: { type: 'array', items: entry },
        everything: { type: 'boolean', description: 'True to empty the truck. The trip stays.' },
      }),
    },
    run: (args) => {
      if (args.everything === true) {
        return changed(store, () => {
          store.clear();
          return 'Took everything off.';
        });
      }
      if (!Array.isArray(args.items) || args.items.length === 0 || !args.items.every(isRecord)) {
        throw new Error('`items` lists what to take off, such as [{ "item": "sofa", "count": 1 }], or `everything` is '
          + 'true.');
      }
      const { items } = store.get();
      const gone: LoadItem[] = [];
      for (const { item, count: asked } of args.items) {
        const left = items.filter((thing) => !gone.includes(thing));
        gone.push(...meantBy(left, readText(item, 'items.item', NAME_LENGTH), readCount(asked, 'items.count')));
      }
      if (gone.length === 0) {
        throw new Error(`Nothing of that is in the truck. ${held(items)}`);
      }
      return changed(store, () => {
        store.remove(gone.map(({ uid }) => uid));
        return `Took off ${countLabels(gone)}.`;
      });
    },
  };
}

// The thing a question is about, as items that are not in the load: one item, or the parts of a set, the largest first.
function askedAbout(args: Args): { label: string; items: LoadItem[] } {
  if (isRecord(args.custom)) {
    const thing = readMeasured(args.custom);
    return { label: thing.name, items: [crateOf('asked-1', thing)] };
  }
  const name = readText(args.item, 'item', NAME_LENGTH);
  const known = matchName(name);
  if (known === null) {
    const close = closeNames(name);
    throw new Error(`No "${name}" in the catalog. ${close.length > 0 ? `Did you mean ${close.join(' or ')}? ` : ''}`
      + 'Otherwise ask the visitor for its size and send it in `custom`.');
  }
  let made = 0;
  const items = itemsFor({ items: [{ item: known, count: 1 }], custom: [] }, () => {
    made += 1;
    return `asked-${made}`;
  });
  const volume = ({ size: { l, h, w } }: LoadItem) => l * h * w;
  return { label: labelOf(known), items: items.sort((a, b) => volume(b) - volume(a)) };
}

function describeFit(store: LoadStore, label: string, items: LoadItem[], ghost: Ghost): string {
  const { plan } = store.get();
  const beside = plan.placements.length > 0 ? ' beside the load' : '';
  if (ghost.fits && ghost.placement) {
    const where = isFree(plan, ghost.placement) ? describePlace(plan, ghost.placement)
      : 'The crew packs the rest around it, so other things move when it is added.';
    return `Yes. ${label} fits this ${plan.truck.name}${beside}, drawn as a green outline. ${where} `
      + 'It is not loaded: add it if the visitor wants it.';
  }
  if (ghost.needs) {
    const larger = TRUCKS.find(({ id }) => id === ghost.needs)!;
    return `Not in this ${plan.truck.name}. ${label}${beside} takes the ${larger.name}. It is not loaded.`;
  }
  const largest = TRUCKS[TRUCKS.length - 1];
  const miss = items.map((item) => missOf(item, largest)).find((found) => found !== null);
  if (!miss) {
    return `No. ${label} goes in an empty ${largest.name}, but no truck takes it${beside}.`;
  }
  const { inches, side } = miss;
  const over = `${inches} inch${inches === 1 ? '' : 'es'} over the ${side}`;
  return `No. ${label} fits none of our trucks: it is ${over} of the ${largest.name}.`;
}

function checkFit({ store }: PageParts): Tool {
  return {
    definition: {
      name: 'check_fit',
      title: 'Check if it fits',
      description: 'Say whether one more thing would fit with what is loaded, without loading it, and outline it in '
        + 'the truck. Send `item`, or `custom` with its measures. The answer names the truck it takes.',
      annotations: READS,
      inputSchema: objectSchema({ item: NAME, custom: MEASURED_SCHEMA }),
    },
    run: (args) => {
      const { label, items: [item, ...others] } = askedAbout(args);
      const ghost = ghostFor(store.get().plan, item, others);
      store.setGhost(ghost);
      return describeFit(store, label, [item, ...others], ghost);
    },
  };
}

function lookAtTruck({ store, view }: PageParts): Tool {
  const angles = ANGLES.map((angle) => `${angle}: ${VIEWS[angle]}`).join('. ');
  return {
    definition: {
      name: 'look_at_truck',
      title: 'Look at the truck',
      description: 'See how the load stands: a picture when you read images, and always a text that lists it from the '
        + 'cab wall to the door. Use it when the visitor asks how it looks or where a thing is.',
      annotations: READS,
      inputSchema: objectSchema({
        view: { type: 'string', enum: ANGLES, description: angles },
        item: { ...NAME, description: 'A thing to point out, by its name.' },
      }),
    },
    run: async (args, { images }) => {
      const angle = readChoice(args.view, 'view', ANGLES);
      const { items, plan } = store.get();
      const name = args.item === undefined ? null : readText(args.item, 'item', NAME_LENGTH);
      const wanted = name === null ? undefined : meantBy(items, name, 1)[0];
      const found = plan.placements.find(({ uid }) => uid === wanted?.uid);
      if (name !== null && !found) {
        throw new Error(`There is no "${name}" in the truck. ${held(items)}`);
      }
      view?.look(angle);
      view?.point(found?.uid ?? null);
      const text = [found && describePlace(plan, found), describeLoad(plan)].filter(Boolean).join('\n');
      // A page without 3D graphics has no picture, and the text says the same.
      const picture = images && view ? await view.snapshot(angle).catch(() => null) : null;
      return picture === null ? text : [
        { type: 'text', text: `${text}\nThe picture shows it ${VIEWS[angle]}.` }, { type: 'image', url: picture.url },
      ];
    },
  };
}

function setTrip({ store }: PageParts): Tool {
  return {
    definition: {
      name: 'set_trip',
      title: 'Set the trip',
      description: 'Write down where the move goes, when, and the stairs at each end. Send what the visitor said and '
        + 'leave out the rest. The miles are worked out here.',
      annotations: { ...CHANGES, idempotentHint: true },
      inputSchema: objectSchema(TRIP_SCHEMA),
    },
    run: (args) => {
      const { change, notes } = readTrip(args, Date.now());
      if (Object.keys(change).length === 0) {
        throw new Error('Give at least one of `from`, `to`, `date`, `stairs_from` and `stairs_to`.');
      }
      return changed(store, () => {
        store.setTrip(change);
        const { trip: { from, to, date }, quote: { miles } } = store.get();
        const road = miles === null ? '' : `, about ${miles.toLocaleString('en-US')} road miles`;
        const day = date ? `, on ${date}` : '';
        return [...notes, `Trip: ${from ?? 'no city yet'} to ${to ?? 'no city yet'}${road}${day}.`].join(' ');
      });
    },
  };
}

function getQuote({ store }: PageParts): Tool {
  return {
    definition: {
      name: 'get_quote',
      title: 'Read the bill',
      description: 'Read everything as it stands: what is in the truck, the trip, and each line of the price.',
      annotations: READS,
      inputSchema: objectSchema({}),
    },
    run: () => {
      const state = store.get();
      const { items, plan, trip, quote } = state;
      if (items.length === 0) {
        return `The truck is empty. Trip: ${trip.from ?? 'no city yet'} to ${trip.to ?? 'no city yet'}.`;
      }
      const weight = quote.weight.toLocaleString('en-US');
      const day = trip.date ? ` On ${trip.date}.` : '';
      return [
        `In the truck: ${listOf(store.order())}.`,
        `${plan.truck.name}, ${percent(plan.fill)} full, ${quote.cuFt} cu ft, ${weight} lb.`,
        `A crew of ${quote.crew} for ${quote.hours} hours.`,
        `Stairs: ${trip.stairsFrom} at the old address, ${trip.stairsTo} at the new one.${day}`,
        ...quote.lines.map(({ label, detail, cents }) => `${label}, ${detail}: ${dollars(cents)}`),
        `Total ${describePrice(state)}`,
        ...(plan.leftOut.length > 0 ? [`Left on the curb: ${countLabels(plan.leftOut)}.`] : []),
        ...(state.hold ? [`Held for the visitor: number ${state.hold.number}, in the ${state.hold.window}.`] : []),
      ].join('\n');
    },
  };
}

function holdTruck({ store, desk }: PageParts): Tool {
  const window = { type: 'string', enum: [...WINDOWS], description: 'When the crew comes.' };
  return {
    definition: {
      name: 'hold_truck',
      title: 'Hold this truck',
      description: 'Hold the truck for a day at the price on the bill. Call it when the visitor asks to book. The site '
        + 'shows them a card with the truck, the day and the price, and nothing is held until they approve it.',
      annotations: CHANGES,
      inputSchema: objectSchema({ date: TRIP_SCHEMA.date, window }, ['date', 'window']),
    },
    run: async (args) => {
      const { date } = readTrip({ date: args.date ?? '' }, Date.now()).change;
      const chosen = readChoice(args.window ?? '', 'window', WINDOWS);
      const { trip, quote, plan } = store.get();
      if (trip.from === null || trip.to === null || quote.totalCents === 0) {
        throw new Error('A truck is held for a load with both of its cities. Load it and call `set_trip` first.');
      }
      // The visitor approved the price on the page, so the desk's own price must be that one.
      const order = store.order();
      const signed = await desk.quote(order);
      if (signed.quote.totalCents !== quote.totalCents) {
        throw new Error(`Nothing is held: the desk's price is ${dollars(signed.quote.totalCents)}, and the visitor `
          + `approved ${dollars(quote.totalCents)}. Tell them, and ask before you try again.`);
      }
      const hold = await desk.hold({ token: signed.token, date: date!, window: chosen });
      store.setHold({ number: hold.number, date: hold.date, window: hold.window }, orderKey(order));
      // The desk packs the load on its own and may play it safe by a size (pack.ts). The price is the same.
      const larger = hold.truck === plan.truck.name ? ''
        : `The desk sends the ${hold.truck} for it, at the same price. `;
      return `Held: number ${hold.number}, a ${hold.truck} on ${hold.date} in the ${hold.window}, for `
        + `${dollars(hold.totalCents)}. ${larger}The mover is made up, so nothing is charged and no truck comes.`;
    },
  };
}

function askForDiscount({ store }: PageParts): Tool {
  const most = { type: 'integer', minimum: 1, maximum: MAX_DISCOUNT };
  return {
    definition: {
      name: DISCOUNT_TOOL,
      title: 'Ask the dispatcher for a discount',
      description: 'Ask the dispatcher for a percentage off. Only a person decides it, so the price stays as it is '
        + 'until they do. Call it when the visitor asks for a better price, with their reason.',
      annotations: CHANGES,
      inputSchema: objectSchema({ percent: most, reason: REASON }, ['percent', 'reason']),
    },
    // The approval gate hands the call to the dispatcher and runs it here only to say what is wrong with it
    // (approval.ts). Nothing here grants a discount, so a page that forgot the gate gives none.
    run: (args) => {
      readDiscount(args);
      if (store.get().quote.totalCents <= 0) {
        throw new Error('There is nothing in the truck to take a discount off. Load it first.');
      }
      throw new Error('Only the dispatcher takes anything off the price, and this page has no way to ask.');
    },
  };
}

export function createPageTools(parts: PageParts): ToolSource {
  parts.desk.welcome(parts.store.session);
  const tools = [addItems, removeItems, checkFit, lookAtTruck, setTrip, getQuote, holdTruck, askForDiscount]
    .map((make) => make(parts));
  return {
    listTools: async () => tools.map(({ definition }) => definition),
    callTool: async (name, args, options = {}) => {
      const tool = tools.find(({ definition }) => definition.name === name);
      if (!tool) {
        throw new Error(`There is no tool ${name}.`);
      }
      onlyKnown(args, name, tool.definition.inputSchema);
      return tool.run(args, options);
    },
  };
}
