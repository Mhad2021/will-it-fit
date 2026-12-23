// Who has to agree to what. The tools that only change the visitor's own load run at once. Holding a truck asks the
// visitor on a card each time. A discount asks a second person, the dispatcher, and the price moves once that person
// agreed and not before: the desk writes the discount down, and the bill shows it from then on.

import type { ApprovalPolicy } from '@tensorpass/aiconnect';
import type { Desk } from '../desk/desk.ts';
import { DISCOUNT_TOOL, readDiscount } from '../desk/office.ts';
import type { LoadStore } from '../engine/store.ts';

// How long a request waits for the dispatcher.
const DISPATCHER_WAIT_MS = 30 * 60_000;

const FREE_TOOLS = ['add_items', 'remove_items', 'check_fit', 'look_at_truck', 'set_trip', 'get_quote'];

// Whether the desk would refuse a call for what it asks, such as 40% off.
function isMistaken(args: Record<string, unknown>): boolean {
  try {
    readDiscount(args);
    return false;
  } catch {
    return true;
  }
}

export function approvalFor(desk: Desk, store: LoadStore): ApprovalPolicy {
  desk.welcome(store.session);
  return {
    // A tool no rule names waits for the visitor.
    mode: 'ask',
    rules: [
      { tool: 'hold_truck', effect: 'ask' },
      // A mistaken call, or one for an empty truck, goes to the tool, which grants nothing and tells the model what to put
      // right. The gate would only say that the request could not be sent.
      { tool: DISCOUNT_TOOL, when: (args) => isMistaken(args) || store.get().quote.totalCents <= 0, effect: 'allow' },
      { tool: DISCOUNT_TOOL, effect: 'cosign' },
      ...FREE_TOOLS.map((tool) => ({ tool, effect: 'allow' as const })),
    ],
    cosignTimeoutMs: DISPATCHER_WAIT_MS,
    requestCosign: (request) => desk.requestCosign(request, store.order()),
    cosignOutcome: async (ticket, signal) => {
      const outcome = await desk.cosignOutcome(ticket, signal);
      if (outcome.status !== 'approved') {
        return outcome;
      }
      store.setDiscount(outcome.percent, outcome.forOrder);
      return { status: 'approved', result: outcome.result };
    },
    withdrawCosign: (ticket) => desk.withdrawCosign(ticket),
  };
}
