// The tools as the visitor's model meets them: through AI Connect's own conversation loop, with a scripted model, the
// approval gate and the desk. What the model reads back is what counts, so the tests read the tool messages.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkApprovalPolicy } from '@tensorpass/aiconnect/approval';
import { runConversation } from '@tensorpass/aiconnect';
import type {
  ApprovalAnswer, ApprovalUpdate, ChatMessage, ChatRequest, CosignTicket, ProviderSession, ToolCall,
} from '@tensorpass/aiconnect';
import { deskOver, pageOffice } from '../desk/desk.ts';
import type { Snapshot } from '../engine/contract.ts';
import { createLoadStore } from '../engine/store.ts';
import { NAMES } from '../engine/words.ts';
import { approvalFor } from './approval.ts';
import { createPageTools } from './pageTools.ts';
import type { ToolView } from './pageTools.ts';
import { SUGGESTIONS } from './suggestions.ts';
import { SYSTEM } from './system.ts';

type Script = ({ name: string; args: Record<string, unknown> }[] | string)[];

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAA'
  + 'AABJRU5ErkJggg==';
const DAY = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
const LOAD = { name: 'add_items', args: { items: [{ item: 'sofa', count: 1 }, { item: 'medium_box', count: 12 }] } };
const TRIP = { name: 'set_trip', args: { from: 'Dallas', to: 'Austin, TX' } };

// A page with its tools and its desk, and a model that plays a script. `answers` are the visitor's clicks on cards.
function page({ view = null as ToolView | null, answers = [] as ApprovalAnswer[] } = {}) {
  const store = createLoadStore();
  const desk = deskOver(pageOffice(Date.now, { read: () => null, write: () => undefined }), 'page');
  const tools = createPageTools({ store, view, desk });
  const policy = approvalFor(desk, store);
  const requests: ChatRequest[] = [];
  const cards: string[] = [];
  const updates: ApprovalUpdate[] = [];
  const play = async (script: Script, toolImages = false) => {
    let calls = 0;
    const session: ProviderSession = {
      providerId: 'scripted', model: 'scripted',
      chat: async (request) => {
        requests.push(request);
        const line = script[requests.length - 1 - played];
        const toolCalls: ToolCall[] = typeof line === 'string' ? [] : line.map(({ name, args }) => {
          calls += 1;
          return { id: `call-${played}-${calls}`, name, arguments: args };
        });
        const content = typeof line === 'string' ? line : '';
        return { message: { role: 'assistant', content, ...(toolCalls.length ? { toolCalls } : {}) },
          finishReason: toolCalls.length ? 'toolCalls' : 'stop', model: 'scripted' };
      },
    };
    const played = requests.length;
    const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM }, { role: 'user', content: 'Go' }];
    const added = await runConversation({ session, tools, messages, toolImages, approval: {
      policy,
      ask: async ({ call }) => {
        cards.push(call.name);
        return answers.shift() ?? 'decline';
      },
      onUpdate: (_call, update) => updates.push(update),
    } });
    return added.flatMap((message) => (message.role === 'tool' ? [message.content] : [])) as string[];
  };
  return { store, desk, tools, policy, play, requests, cards, updates };
}

test('one answer sets the trip and loads a home, with no card, and the model reads what came of it', async () => {
  const { store, play, cards, requests } = page();
  const [trip, load] = await play([[TRIP, LOAD], 'Loaded.']);
  assert.match(trip, /^Trip: Dallas, TX to Austin, TX, about 208 road miles\./);
  assert.match(load, /^Loaded 13 things\. 10 ft truck, \d+% full\. Total \$[\d,.]+, Dallas, TX to Austin, TX\. Room for about \d+ more medium boxes\.$/);
  assert.equal(store.get().items.length, 13);
  assert.deepEqual(cards, []);
  // What the visitor pays for on each question: the tools' names, words and schemas.
  assert.ok(JSON.stringify(requests[0].tools).length < 9_500, `${JSON.stringify(requests[0].tools).length}`);
});

test('a name the catalog does not know leaves the rest loaded, and says what to do about it', async () => {
  const { store, play } = page();
  const items = [{ item: 'couch', count: 1 }, { item: 'horse', count: 1 }];
  const add = (wanted: typeof items) => ({ name: 'add_items', args: { items: wanted } });
  const [first, second] = await play([[add(items)], [add([items[1]])], 'Done.']);
  assert.match(first, /Loaded 1 thing\. Took "couch" as Sofa\. Not loaded: "horse": give its size in `custom`\. The rest is on, so send only these again\./);
  assert.equal(second, 'Tool error: Nothing was loaded. "horse": give its size in `custom`.');
  assert.equal(store.get().items.length, 1);
});

test('a price or any other word a tool does not have is refused, and changes nothing', async () => {
  const { store, play } = page();
  const answers = await play([[LOAD, TRIP], [
    { name: 'add_items', args: { items: [{ item: 'desk', count: 1 }], totalCents: 1 } },
    { name: 'get_quote', args: { discountPercent: 25 } }, { name: 'set_trip', args: { to: 'Houston', price: 1 } },
    { name: 'set_price', args: { totalCents: 1 } },
  ], 'No.']);
  assert.match(answers[2], /^Tool error: `add_items` takes `items`, `custom`, and no `totalCents`\.$/);
  assert.match(answers[3], /^Tool error: `get_quote` takes nothing, so no `discountPercent`\.$/);
  assert.match(answers[4], /and no `price`/);
  assert.match(answers[5], /^Tool error: this tool is not available/);
  assert.deepEqual([store.get().items.length, store.get().trip.to, store.get().discountPercent], [13, 'Austin, TX', 0]);
});

test('things come off by the name they went on with, a whole set or a custom thing too', async () => {
  const { store, play } = page();
  const clock = { name: 'Grandfather clock', length_in: 22, width_in: 14, height_in: 80, weight_lb: 120, count: 1 };
  const off = (item: string, count = 1) => ({ name: 'remove_items', args: { items: [{ item, count }] } });
  const items = [{ item: 'queen_bed', count: 1 }, { item: 'sofa', count: 2 }];
  const answers = await play([
    [{ name: 'add_items', args: { items, custom: [clock] } }],
    [off('bed'), off('couches', 5), off('grandfather CLOCK')],
    [off('piano')],
    [{ name: 'remove_items', args: { everything: true } }],
    'Empty.',
  ]);
  assert.match(answers[1], /^Took off 1 × Queen mattress, 1 × Box spring, 1 × Bed frame, taken apart, 1 × Headboard\./);
  assert.match(answers[2], /^Took off 2 × Sofa\./);
  assert.match(answers[3], /^Took off 1 × Grandfather clock\. The truck is empty\.$/);
  assert.match(answers[4], /^Tool error: Nothing of that is in the truck\. It holds: nothing\./);
  assert.equal(answers[5], 'Took everything off. The truck is empty.');
  assert.equal(store.get().items.length, 0);
});

test('a question about a thing draws it and loads nothing, in each of its four answers', async () => {
  const { store, play } = page();
  const ask = (args: Record<string, unknown>) => ({ name: 'check_fit', args });
  const statue = { name: 'Statue', length_in: 40, width_in: 40, height_in: 104, weight_lb: 200 };
  const [fits] = await play([[ask({ item: 'motorcycle' })], 'Yes.']);
  assert.match(fits, /^Yes\. Motorcycle fits this 10 ft truck, drawn as a green outline\. Motorcycle stands on the floor, .+ It is not loaded/);
  assert.ok(store.get().ghost?.fits);
  const answers = await play([[
    ask({ item: 'hot tub' }), ask({ custom: statue }), ask({ item: 'king bed' }), ask({ item: 'unicorn' }), ask({}),
  ], 'So.']);
  assert.match(answers[0], /^Not in this 10 ft truck\. Hot tub, on its side takes the 15 ft truck\./);
  assert.match(answers[1], /^No\. Statue fits none of our trucks: it is 5 inches over the height of the 26 ft truck\.$/);
  assert.match(answers[2], /King bed takes the 15 ft truck/);
  assert.match(answers[3], /^Tool error: No "unicorn" in the catalog\. Otherwise ask the visitor for its size/);
  assert.match(answers[4], /^Tool error: `item` is a text/);
  assert.equal(store.get().items.length, 0);
});

const pictureView = (asked: string[]): ToolView => ({
  look: (angle) => asked.push(`look ${angle}`), point: (uid) => asked.push(`point ${uid}`),
  snapshot: async (angle): Promise<Snapshot> => ({ url: PIXEL, width: 1, height: 1, angle }),
});

test('a look is a picture for a model that reads them, and always the load in words', async () => {
  const asked: string[] = [];
  const { tools, play } = page({ view: pictureView(asked) });
  await play([[LOAD], 'Loaded.']);
  const look = (images: boolean) => tools.callTool('look_at_truck', { view: 'side', item: 'sofa' }, { images });
  const [text, picture] = await look(true) as { type: string; text?: string; url?: string }[];
  assert.deepEqual([picture.type, picture.url], ['image', PIXEL]);
  assert.match(text.text!, /^Sofa stands .+\nA 10 ft truck, \d+% full, loaded \d+ of 119 inches deep\.\nFrom the cab wall to the door:\n0 to \d+ in: on the floor /);
  assert.match(text.text!, /The picture shows it from the passenger's side with its wall open\.$/);
  assert.equal(typeof await look(false), 'string');
  assert.deepEqual(asked.slice(0, 2), ['look side', 'point sofa-1']);
});

test('through the loop, the picture reaches a model that takes images, and its text one that does not', async () => {
  const { play, requests } = page({ view: pictureView([]) });
  await play([[LOAD, { name: 'look_at_truck', args: {} }], 'Nice.'], true);
  // Node has no canvas to draw the picture again in, so the loop itself gives the model the picture's description. What
  // this test holds is that the tool answered the loop with an image, and that no text of the load was lost.
  const seen = String(requests[1].messages.at(-1)!.content);
  assert.match(seen, /"type":"image","mimeType":"image\/png"/);
  assert.match(seen, /From the cab wall to the door/);
  const [, words] = await play([[LOAD, { name: 'look_at_truck', args: {} }], 'Nice.'], false);
  assert.match(words, /^A \d+ ft truck, /);
});

test('a page that draws no truck still describes it', async () => {
  const broken: ToolView = {
    look: () => undefined, point: () => undefined, snapshot: () => Promise.reject(new Error('No WebGL')),
  };
  for (const view of [null, broken]) {
    const { tools } = page({ view });
    assert.equal(await tools.callTool('look_at_truck', {}, { images: true }), 'The 10 ft truck is empty.');
  }
});

test('a truck is held only after the visitor approved the card, at the price on the bill', async () => {
  const hold = { name: 'hold_truck', args: { date: DAY, window: 'morning' } };
  const { store, play, cards } = page({ answers: ['decline', 'approve', 'approve'] });
  const [, , declined] = await play([[LOAD, TRIP], [hold], 'Not held.']);
  assert.match(declined, /the visitor declined this action, so it did not run/);
  assert.equal(store.get().trip.date, null);
  const [held] = await play([[hold], 'Held.']);
  const total = (store.get().quote.totalCents / 100).toFixed(2);
  assert.match(held, /^Held: number WIF-[2-9A-Z]{6}, a 10 ft truck on /);
  assert.ok(held.includes(` on ${DAY} in the morning, for $${total}.`), held);
  assert.deepEqual([store.get().trip.date, cards], [DAY, ['hold_truck', 'hold_truck']]);
  const [late] = await play([[{ name: 'hold_truck', args: { date: '2020-01-01', window: 'morning' } }], 'No.']);
  assert.match(late, /^Tool error: `date` is a day from today/);
  // The model hears that the truck it held is not for the load it changed.
  const { number } = store.get().hold!;
  const [bill, more, back] = await play([[
    { name: 'get_quote', args: {} }, { name: 'add_items', args: { items: [{ item: 'bicycle', count: 1 }] } },
    { name: 'remove_items', args: { items: [{ item: 'bicycle', count: 1 }] } },
  ], 'Back as it was.']);
  assert.ok(bill.endsWith(`Held for the visitor: number ${number}, in the morning.`), bill);
  assert.ok(more.endsWith(` The truck held as ${number} is for the move before this change. Offer to hold one for this move.`), more);
  assert.doesNotMatch(back, /held as/);
  assert.equal(store.get().hold!.number, number);
});

test('a truck is not held for half a trip, nor at another price than the visitor approved', async () => {
  const args = { date: DAY, window: 'afternoon' };
  const { tools, store } = page();
  store.add({ items: [{ item: 'sofa', count: 1 }], custom: [] });
  await assert.rejects(async () => tools.callTool('hold_truck', args), /with both of its cities/);
  store.setTrip({ from: 'Dallas, TX', to: 'Austin, TX' });
  // A discount only the page believes in, as a script in the page could set.
  store.setDiscount(25);
  await assert.rejects(async () => tools.callTool('hold_truck', args), /Nothing is held: the desk's price is \$842\.50, and the visitor approved \$631\.87/);
});

test('a discount waits for the dispatcher, moves the price once approved, and never before', async () => {
  const { store, desk, policy, play, updates, cards } = page();
  const ask = { name: 'ask_for_discount', args: { percent: 10, reason: 'A cheaper quote' } };
  const [, , asked] = await play([[LOAD, TRIP], [ask], 'I asked Dana.']);
  assert.match(asked, /^This action is waiting for approval by Dana\./);
  const before = store.get().quote.totalCents;
  const ticket = updates.at(-1)!.ticket as CosignTicket;
  const shown = await new Promise<unknown[]>((resolve) => {
    desk.watch((requests) => requests.length > 0 && resolve(requests));
  });
  assert.deepEqual(shown, [
    { id: ticket.id, percent: 10, reason: 'A cheaper quote', truck: '10 ft truck', totalCents: before },
  ]);
  const outcome = policy.cosignOutcome!(ticket, new AbortController().signal);
  await desk.decide(ticket.id, true);
  assert.deepEqual(await outcome, { status: 'approved', result: 'Dana took 10% off.' });
  assert.deepEqual([store.get().discountPercent, store.get().quote.totalCents], [10, before - Math.round(before / 10)]);
  assert.deepEqual(cards, []);
});

test('a refused, a withdrawn and a changed request leave the price alone', async () => {
  const { store, desk, policy, play, updates } = page();
  const ask = { name: 'ask_for_discount', args: { percent: 20, reason: 'Please' } };
  const ticketOf = async (script: Script) => {
    await play(script);
    return updates.at(-1)!.ticket as CosignTicket;
  };
  const never = new AbortController().signal;
  const first = await ticketOf([[LOAD, TRIP], [ask], 'Asked.']);
  const full = store.get().quote.totalCents;
  await desk.decide(first.id, false);
  assert.deepEqual(await policy.cosignOutcome!(first, never), { status: 'refused' });
  const second = await ticketOf([[ask], 'Asked.']);
  await policy.withdrawCosign!(second);
  await assert.rejects(desk.decide(second.id, true), /settled already/);
  assert.equal(store.get().quote.totalCents, full);
  // Approved for the load Dana saw. The visitor added a piano meanwhile, so its price has no discount.
  const third = await ticketOf([[ask], 'Asked.']);
  store.add({ items: [{ item: 'upright_piano', count: 1 }], custom: [] });
  await desk.decide(third.id, true);
  await policy.cosignOutcome!(third, never);
  assert.equal(store.get().discountPercent, 0);
  store.remove(['upright_piano-1']);
  assert.equal(store.get().discountPercent, 20);
});

test('a discount no dispatcher may give comes back to the model with the reason, and reaches nobody', async () => {
  const { store, play, updates } = page();
  const ask = (args: Record<string, unknown>) => ({ name: 'ask_for_discount', args: { reason: 'Please', ...args } });
  const [, , far, half, more] = await play([
    [LOAD, TRIP], [ask({ percent: 90 }), ask({ percent: 2.5 }), ask({ percent: 5, approved: true })], 'At most 25.',
  ]);
  assert.match(far, /^Tool error: `percent` is a whole number from 1 to 25\. It was 90\.$/);
  assert.match(half, /It was 2\.5\.$/);
  assert.match(more, /and no `approved`\.$/);
  assert.deepEqual([updates, store.get().discountPercent], [[], 0]);
});

test('a discount on an empty truck is refused with the reason, and reaches nobody', async () => {
  const { play, updates } = page();
  const [answer] = await play([[{ name: 'ask_for_discount', args: { percent: 10, reason: 'Please' } }], 'Load first.']);
  assert.equal(answer, 'Tool error: There is nothing in the truck to take a discount off. Load it first.');
  assert.deepEqual(updates, []);
});

test('a page that lost the approval gate gives no discount', async () => {
  const { tools } = page();
  await assert.rejects(async () => tools.callTool('ask_for_discount', { percent: 25, reason: 'x' }), /nothing in the truck/);
  await tools.callTool('add_items', { items: [{ item: 'sofa', count: 1 }] });
  await assert.rejects(async () => tools.callTool('ask_for_discount', { percent: 25, reason: 'x' }), /Only the dispatcher takes anything off/);
});

// What the SDK's own demo uses, and what Claude, ChatGPT, Gemini and Grok all read.
const SCHEMA_WORDS = ['type', 'description', 'properties', 'required', 'items', 'enum', 'minimum', 'maximum'];

test('every tool says what it is, in the words of JSON Schema that every provider reads', async () => {
  const { tools, policy } = page();
  const list = await tools.listTools();
  assert.deepEqual(list.map(({ name }) => name), [
    'add_items', 'remove_items', 'check_fit', 'look_at_truck', 'set_trip', 'get_quote', 'hold_truck',
    'ask_for_discount',
  ]);
  const walk = (schema: Record<string, unknown>) => {
    assert.deepEqual(Object.keys(schema).filter((word) => !SCHEMA_WORDS.includes(word)), []);
    if (schema.type === 'object') {
      Object.values(schema.properties as Record<string, Record<string, unknown>>).forEach(walk);
    } else if (schema.type === 'array') {
      walk(schema.items as Record<string, unknown>);
    }
  };
  for (const { title, description, annotations, inputSchema } of list) {
    assert.ok(title && description.length > 40 && annotations);
    walk(inputSchema);
  }
  const reading = list.filter(({ annotations }) => annotations?.readOnlyHint).map(({ name }) => name);
  assert.deepEqual(reading, ['check_fit', 'look_at_truck', 'get_quote']);
  assert.equal(checkApprovalPolicy(policy), policy);
});

test('the instructions name only tools that exist, and the suggestions are short', async () => {
  const names = (await page().tools.listTools()).map(({ name }) => name);
  const mentioned = SYSTEM.match(/\b[a-z]+_[a-z_]+\b/g) ?? [];
  assert.ok(mentioned.length > 0, 'it names a tool');
  assert.deepEqual(mentioned.filter((name) => !names.includes(name) && !NAMES.includes(name)), []);
  assert.ok(SYSTEM.length < 2_400, `${SYSTEM.length}`);
  assert.ok(SUGGESTIONS.length >= 3 && SUGGESTIONS.length <= 4 && SUGGESTIONS.every((text) => text.length <= 50));
});
