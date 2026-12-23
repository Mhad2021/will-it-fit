// The mover's desk: it prices a load, signs the price, holds a truck against it, and hands a discount to the
// dispatcher.
//
// The visitor's AI belongs to the visitor, so the desk trusts it as much as it trusts the visitor. It may ask for
// anything, and it never sets a price: the desk takes what is moved and where, packs and prices it here with the page's
// own engine, and reads nothing else. A discount exists only once the dispatcher approved it, for the load the
// dispatcher saw.
//
// These rules run in two places: on the server (server/app.ts), where the ledger, the signature and the permits are out
// of the visitor's reach, and in the page when the site has no server (desk.ts), where they show the same behaviour and
// protect nothing.

import type { CosignOutcome } from '@tensorpass/aiconnect';
import type { Quote } from '../engine/contract.ts';
import { packLoad } from '../engine/pack.ts';
import { MAX_DISCOUNT, priceLoad } from '../engine/quote.ts';
import { orderKey, readOrder, readTrip, tripOf } from '../engine/trip.ts';
import type { Order } from '../engine/trip.ts';
import { countOf, isRecord, itemsFor, MOST_ITEMS, readNumber, refuseOthers } from '../engine/wanted.ts';

// The person who decides on a discount, as the visitor and the model read the name.
export const DISPATCHER = 'Dana';
export const DISCOUNT_TOOL = 'ask_for_discount';
export const WINDOWS = ['morning', 'afternoon'] as const;

const MINUTE = 60_000;
export const QUOTE_LIFETIME_MS = 30 * MINUTE;
// The longest a request waits for the dispatcher, whatever the page asked.
const MOST_WAIT_MS = 24 * 60 * MINUTE;
// How long the desk remembers a hold, a settled request and a discount.
const KEPT_MS = 7 * 24 * 60 * MINUTE;
const REASON_LENGTH = 200;
// A call that waits looks again at least this often, so an answer given in another process is not missed.
const LONGEST_NAP_MS = 5_000;

// Why the desk said no, with the HTTP status that says it to a client.
export class Refusal extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'Refusal';
    this.status = status;
  }
}

// Where the desk writes things down. An entry is gone once its time has passed.
export interface Ledger {
  read(key: string): Promise<unknown>;
  write(key: string, value: unknown, until: number): Promise<void>;
  // Writes an entry only where there is none, and says whether it did. Two calls at once get one true and one false.
  enter(key: string, value: unknown, until: number): Promise<boolean>;
  list(prefix: string): Promise<unknown[]>;
}

// Signs what the desk hands out, and reads it back only if nobody changed it.
export interface Seal {
  sign(claims: QuoteClaims): Promise<string>;
  open(token: string): Promise<QuoteClaims | null>;
}

export interface DiscountCall {
  name: string;
  arguments: { percent: number; reason: string };
}

// A dispatcher's permission for one call of one visitor, which is spent once.
export interface Permits {
  issue(visitor: string, call: DiscountCall): string;
  // Rejects when the permit is for another call or visitor, too old, or spent.
  spend(permit: string, visitor: string, call: DiscountCall): Promise<void>;
}

export interface QuoteClaims {
  id: string;
  visitor: string;
  truck: string;
  totalCents: number;
  // Null when a city is missing, so the price is for the loading alone.
  miles: number | null;
  expiresAt: number;
}

export interface SignedQuote {
  quote: Quote;
  truck: string;
  // What fits no truck beside the rest, by name.
  leftOut: string[];
  token: string;
  expiresAt: number;
}

export interface Hold {
  number: string;
  date: string;
  window: string;
  truck: string;
  totalCents: number;
}

export interface HoldRequest {
  token: string;
  date: string;
  window: string;
}

// A request as the dispatcher reads it. `truck` is the truck's name and `totalCents` the price before the discount.
export interface DeskRequest {
  id: string;
  percent: number;
  reason: string;
  truck: string;
  totalCents: number;
}

export interface Asked {
  call: { name: string; arguments: Record<string, unknown> };
  order: Order;
  // How long it may wait for the dispatcher. A moment would be one on the visitor's clock, which may be hours off.
  waitMs: number;
}

// An approval also says what it is for: the percent, and the key of the order the dispatcher saw.
export type DeskOutcome = (Extract<CosignOutcome, { status: 'approved' }> & { percent: number; forOrder: string })
  | Exclude<CosignOutcome, { status: 'approved' }>;

export interface Office {
  quote(visitor: string, order: Order): Promise<SignedQuote>;
  hold(visitor: string, request: HoldRequest): Promise<Hold>;
  ask(visitor: string, asked: Asked): Promise<{ id: string; approver: string }>;
  // Waits until the request is settled or its time has passed. Rejects with the signal's reason once that aborts.
  outcome(visitor: string, id: string, signal: AbortSignal): Promise<DeskOutcome>;
  withdraw(visitor: string, id: string): Promise<void>;
  // The requests that wait: every one for a dispatcher, or one visitor's own.
  waiting(visitor?: string): Promise<DeskRequest[]>;
  decide(id: string, approve: boolean, visitor?: string): Promise<void>;
}

export interface OfficeParts {
  ledger: Ledger;
  seal: Seal;
  permits: Permits;
  now?: () => number;
}

interface Request extends DeskRequest {
  visitor: string;
  call: DiscountCall;
  forOrder: string;
  expiresAt: number;
}

interface Settled {
  status: 'approved' | 'refused' | 'withdrawn';
}

interface Discount {
  percent: number;
  forOrder: string;
}

// Packs and prices an order, and refuses one that names things the catalog does not know or too many of them.
function priced(order: unknown, now: number, discountOf: (key: string) => number) {
  if (!isRecord(order)) {
    throw new Refusal(400, 'An order says what is moved and where.');
  }
  refuseOthers(order, ['items', 'custom', 'from', 'to', 'date', 'stairs_from', 'stairs_to'], 'An order');
  const { order: read, unknown } = readOrder(order, now);
  if (unknown.length > 0 || countOf(read) > MOST_ITEMS) {
    throw new Refusal(400, unknown.length > 0 ? unknown.join('. ') : `One move takes ${MOST_ITEMS} things at most.`);
  }
  let made = 0;
  const plan = packLoad(itemsFor(read, (kind) => {
    made += 1;
    return `${kind}-${made}`;
  }));
  const key = orderKey(read);
  return { key, plan, quote: priceLoad(plan, tripOf(read), { discountPercent: discountOf(key) }) };
}

// What a discount call asks for, or an error that says what is wrong with it.
export function readDiscount(args: Record<string, unknown>): DiscountCall['arguments'] {
  refuseOthers(args, ['percent', 'reason'], `\`${DISCOUNT_TOOL}\``);
  const percent = readNumber(args.percent, 'percent', { least: 1, most: MAX_DISCOUNT, whole: true });
  return { percent, reason: typeof args.reason === 'string' ? args.reason.trim().slice(0, REASON_LENGTH) : '' };
}

// The call a request is about, read again from what the page sent. The discount is in it and nowhere else.
function readCall({ name, arguments: args }: Asked['call']): DiscountCall {
  if (name !== DISCOUNT_TOOL || !isRecord(args)) {
    throw new Refusal(400, `The dispatcher decides on ${DISCOUNT_TOOL} alone.`);
  }
  return { name, arguments: readDiscount(args) };
}

// Letters and digits nobody confuses on the phone.
function holdNumber(): string {
  const letters = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `WIF-${Array.from(bytes, (byte) => letters[byte % letters.length]).join('')}`;
}

// Wakes the calls that wait for a request to be settled. They live in this process alone: a call that waits elsewhere
// asks again on its own.
function createBell() {
  const waiting = new Map<string, Set<() => void>>();
  return {
    ring: (id: string) => waiting.get(id)?.forEach((wake) => wake()),
    // Resolves when the bell rings for the request or its time comes, and rejects once the signal aborts.
    wait: (id: string, ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
      const wakes = waiting.get(id) ?? new Set();
      waiting.set(id, wakes);
      const leave = (settle: () => void) => {
        clearTimeout(timer);
        wakes.delete(wake);
        signal.removeEventListener('abort', stop);
        if (wakes.size === 0) {
          waiting.delete(id);
        }
        settle();
      };
      const wake = () => leave(resolve);
      const stop = () => leave(() => reject(signal.reason));
      const timer = setTimeout(wake, ms);
      wakes.add(wake);
      signal.addEventListener('abort', stop);
      if (signal.aborted) {
        stop();
      }
    }),
  };
}

// Any mistake in what was sent, as a refusal the caller can read.
async function reading<T>(work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw error instanceof Refusal ? error : new Refusal(400, error instanceof Error ? error.message : String(error));
  }
}

export class MoversOffice implements Office {
  private readonly ledger: Ledger;
  private readonly seal: Seal;
  private readonly permits: Permits;
  private readonly now: () => number;
  private readonly bell = createBell();

  constructor({ ledger, seal, permits, now = Date.now }: OfficeParts) {
    this.ledger = ledger;
    this.seal = seal;
    this.permits = permits;
    this.now = now;
  }

  quote(visitor: string, order: Order): Promise<SignedQuote> {
    return reading(async () => {
      const discount = await this.ledger.read(`discount:${visitor}`) as Discount | undefined;
      const { plan, quote } = priced(order, this.now(), (key) => (discount?.forOrder === key ? discount.percent : 0));
      const expiresAt = this.now() + QUOTE_LIFETIME_MS;
      const { truck: { name: truck }, leftOut } = plan;
      const { totalCents, miles } = quote;
      const token = await this.seal.sign({ id: crypto.randomUUID(), visitor, truck, totalCents, miles, expiresAt });
      return { quote, truck, leftOut: leftOut.map(({ label }) => label), token, expiresAt };
    });
  }

  hold(visitor: string, { token, date, window }: HoldRequest): Promise<Hold> {
    return reading(async () => {
      const claims = typeof token === 'string' ? await this.seal.open(token) : null;
      if (!claims || claims.visitor !== visitor) {
        throw new Refusal(403, 'This desk did not sign that quote for you, or it was changed since.');
      }
      if (claims.expiresAt <= this.now()) {
        throw new Refusal(409, 'That quote has expired. Ask for a new one.');
      }
      if (claims.miles === null || claims.totalCents <= 0) {
        throw new Refusal(409, 'A truck is held for a load with both of its cities.');
      }
      if (!(WINDOWS as readonly string[]).includes(window)) {
        throw new Refusal(400, `\`window\` is ${WINDOWS.join(' or ')}.`);
      }
      readTrip({ date: date ?? '' }, this.now());
      const { truck, totalCents } = claims;
      const hold: Hold = { number: holdNumber(), date, window, truck, totalCents };
      // One quote holds one truck. Asked again, the desk answers with the hold it made.
      const key = `hold:${claims.id}`;
      return await this.ledger.enter(key, hold, this.now() + KEPT_MS) ? hold : await this.ledger.read(key) as Hold;
    });
  }

  ask(visitor: string, { call, order, waitMs }: Asked): Promise<{ id: string; approver: string }> {
    return reading(async () => {
      const asked = readCall(call);
      const { key, plan, quote } = priced(order, this.now(), () => 0);
      if (quote.totalCents <= 0) {
        throw new Refusal(409, 'There is nothing in the truck to take a discount off.');
      }
      if ((await this.waiting(visitor)).length > 0) {
        throw new Refusal(409, 'The dispatcher has a request of yours already.');
      }
      const request: Request = {
        ...asked.arguments, id: crypto.randomUUID(), visitor, call: asked, forOrder: key,
        truck: plan.truck.name, totalCents: quote.totalCents,
        expiresAt: this.now() + (Number.isFinite(waitMs) ? Math.min(waitMs, MOST_WAIT_MS) : 0),
      };
      await this.ledger.write(`request:${request.id}`, request, this.now() + KEPT_MS);
      return { id: request.id, approver: DISPATCHER };
    });
  }

  async outcome(visitor: string, id: string, signal: AbortSignal): Promise<DeskOutcome> {
    const { percent, forOrder, expiresAt } = await this.requestOf(id, visitor);
    for (;;) {
      signal.throwIfAborted();
      const settled = await this.ledger.read(`settled:${id}`) as Settled | undefined;
      if (settled?.status === 'approved') {
        return { status: 'approved', result: `${DISPATCHER} took ${percent}% off.`, percent, forOrder };
      }
      if (settled) {
        return { status: 'refused' };
      }
      const left = expiresAt - this.now();
      if (left <= 0) {
        return { status: 'expired' };
      }
      await this.bell.wait(id, Math.min(left, LONGEST_NAP_MS), signal);
    }
  }

  async withdraw(visitor: string, id: string): Promise<void> {
    await this.settle(await this.requestOf(id, visitor), 'withdrawn');
    this.bell.ring(id);
  }

  async waiting(visitor?: string): Promise<DeskRequest[]> {
    const requests = await this.ledger.list('request:') as Request[];
    const open = requests.filter((request) => request.expiresAt > this.now()
      && (visitor === undefined || request.visitor === visitor));
    const settled = await Promise.all(open.map(({ id }) => this.ledger.read(`settled:${id}`)));
    return open.filter((_request, i) => settled[i] === undefined)
      .map(({ id, percent, reason, truck, totalCents }) => ({ id, percent, reason, truck, totalCents }));
  }

  async decide(id: string, approve: boolean, visitor?: string): Promise<void> {
    const request = await this.requestOf(id, visitor);
    if (approve) {
      await this.approve(request);
    } else {
      await this.settle(request, 'refused');
    }
    this.bell.ring(id);
  }

  // The dispatcher's approval issues a permit for this very call of this visitor, and the discount is written against
  // that permit alone, which is spent as it is checked.
  private async approve(request: Request): Promise<void> {
    const { visitor, call, forOrder, percent } = request;
    await this.permits.spend(this.permits.issue(visitor, call), visitor, call);
    await this.settle(request, 'approved');
    await this.ledger.write(`discount:${visitor}`, { percent, forOrder } satisfies Discount, this.now() + KEPT_MS);
  }

  // A request of the visitor, or of anyone for a dispatcher, who gives no visitor.
  private async requestOf(id: string, visitor?: string): Promise<Request> {
    const request = await this.ledger.read(`request:${id}`) as Request | undefined;
    if (!request || (visitor !== undefined && request.visitor !== visitor)) {
      throw new Refusal(404, 'The desk has no such request.');
    }
    return request;
  }

  // The first one to settle a request settles it: the dispatcher's answer, or the visitor who takes it back.
  private async settle({ id, expiresAt }: Request, status: Settled['status']): Promise<void> {
    if (this.now() >= expiresAt) {
      throw new Refusal(409, 'This request was not answered in time.');
    }
    if (!await this.ledger.enter(`settled:${id}`, { status } satisfies Settled, this.now() + KEPT_MS)) {
      throw new Refusal(409, 'This request is settled already.');
    }
  }
}
