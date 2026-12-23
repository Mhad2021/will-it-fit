// The page's way to the mover's desk. With a server, every price, hold and approval is worked out and signed there.
// Without one, as on static hosting, the page keeps a desk of its own with the same rules (office.ts), so the visit
// goes the same way and `where` says that nothing in it is protected from the visitor.
//
// The desk knows a visitor by the session the load keeps (store.ts). `welcome` says it once, before anything else.

import type { CosignRequest, CosignTicket } from '@tensorpass/aiconnect';
import type { Order } from '../engine/trip.ts';
import { httpOffice } from './httpOffice.ts';
import { memoryLedger } from './ledger.ts';
import type { Kept } from './ledger.ts';
import { MoversOffice } from './office.ts';
import type { DeskOutcome, DeskRequest, Hold, HoldRequest, Office, Permits, Seal, SignedQuote } from './office.ts';

export type { DeskOutcome, DeskRequest, Hold, HoldRequest, SignedQuote } from './office.ts';

export interface Desk {
  readonly where: 'server' | 'page';
  // Says who the visitor is.
  welcome(session: string): void;
  // The price the desk stands by, with the token that holds a truck against it.
  quote(order: Order): Promise<SignedQuote>;
  hold(request: HoldRequest): Promise<Hold>;
  // The three sides of a request for the dispatcher, as AI Connect's `cosign` rule asks for them.
  requestCosign(request: CosignRequest, order: Order): Promise<{ id: string; approver: string }>;
  cosignOutcome(ticket: CosignTicket, signal: AbortSignal): Promise<DeskOutcome>;
  withdrawCosign(ticket: CosignTicket): Promise<void>;
  // Calls the listener with the visitor's requests that wait for the dispatcher, now and at each change.
  watch(listener: (requests: DeskRequest[]) => void): () => void;
  decide(id: string, approve: boolean): Promise<void>;
}

export function deskOver(office: Office, where: Desk['where']): Desk {
  const listeners = new Set<(requests: DeskRequest[]) => void>();
  let visitor = '';
  let waiting: DeskRequest[] = [];

  // Reads the waiting requests again after each thing that may change them. A desk that shows the visitor no requests,
  // as one whose dispatcher has a PIN, leaves the list empty.
  const refresh = async () => {
    const asked = visitor;
    const next = asked === '' ? [] : await office.waiting(asked).catch(() => []);
    // Another visitor may have come in the meantime, whose own reading is on its way.
    if (asked === visitor && JSON.stringify(next) !== JSON.stringify(waiting)) {
      waiting = next;
      listeners.forEach((listener) => listener(waiting));
    }
  };
  const thenRefresh = async <T>(work: Promise<T>): Promise<T> => {
    try {
      return await work;
    } finally {
      await refresh();
    }
  };

  return {
    where,
    welcome: (session) => {
      if (session !== visitor) {
        visitor = session;
        void refresh();
      }
    },
    quote: (order) => office.quote(visitor, order),
    hold: (request) => office.hold(visitor, request),
    requestCosign: ({ call: { name, arguments: args }, expiresAt }, order) => (
      thenRefresh(office.ask(visitor, { call: { name, arguments: args }, order, waitMs: expiresAt - Date.now() }))
    ),
    cosignOutcome: (ticket, signal) => thenRefresh(office.outcome(visitor, ticket.id, signal)),
    withdrawCosign: (ticket) => thenRefresh(office.withdraw(visitor, ticket.id)),
    watch: (listener) => {
      listeners.add(listener);
      listener(waiting);
      return () => listeners.delete(listener);
    },
    decide: (id, approve) => thenRefresh(office.decide(id, approve, visitor)),
  };
}

const KEY = 'will-it-fit:desk';

// The tab's storage, for a page whose desk would otherwise forget a request at a reload that the chat still follows.
const tab: Kept = {
  read: () => {
    try {
      return globalThis.sessionStorage?.getItem(KEY) ?? null;
    } catch {
      return null;
    }
  },
  write: (text) => {
    try {
      globalThis.sessionStorage?.setItem(KEY, text);
    } catch {
      // A full or a blocked storage only loses the desk's memory at the next reload.
    }
  },
};

// The page's own desk. It has nobody to protect a price from, so its seal is the plain text of the claims, and a permit
// needs no signature.
export function pageOffice(now: () => number = Date.now, kept: Kept = tab): Office {
  const seal: Seal = {
    sign: async (claims) => JSON.stringify(claims),
    open: async (token) => {
      try {
        return JSON.parse(token);
      } catch {
        return null;
      }
    },
  };
  const permits: Permits = { issue: () => '', spend: async () => undefined };
  return new MoversOffice({ ledger: memoryLedger(now, kept), seal, permits, now });
}

// The desk at `base`, such as `/api`, or the page's own when there is no server or it does not answer as one.
export async function connectDesk(base: string | null): Promise<Desk> {
  const office = base === null ? null : await httpOffice(base);
  return office ? deskOver(office, 'server') : deskOver(pageOffice(), 'page');
}
