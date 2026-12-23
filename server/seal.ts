// What the server signs, with one key that never leaves it. A quote travels through the visitor's page and comes back
// to hold a truck, so it carries a signature over every word of it. A discount rests on AI Connect's own approval token
// (@tensorpass/aiconnect/approval-token), which binds the tool, its arguments and the visitor's session, and is spent
// once: the dispatcher's approval issues it, and the desk writes the discount against it alone.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { issueApprovalToken, verifyApprovalToken } from '@tensorpass/aiconnect/approval-token';
import type { Ledger, Permits, QuoteClaims, Seal } from '../src/desk/office.ts';

const PERMIT_LIFETIME_MS = 5 * 60_000;
const LONGEST_TOKEN = 2_000;

// A key of its own for each use, so a signature made for one thing never passes for another.
const keyFor = (key: Uint8Array, use: string) => createHmac('sha256', key).update(use).digest();

export function quoteSeal(key: Uint8Array): Seal {
  const quoteKey = keyFor(key, 'quote');
  const signatureOf = (data: string) => createHmac('sha256', quoteKey).update(data).digest();
  return {
    sign: async (claims) => {
      const data = Buffer.from(JSON.stringify(claims)).toString('base64url');
      return `${data}.${signatureOf(data).toString('base64url')}`;
    },
    open: async (token) => {
      const [data, signature, ...more] = token.length > LONGEST_TOKEN ? [] : token.split('.');
      if (data === undefined || signature === undefined || more.length > 0) {
        return null;
      }
      const given = Buffer.from(signature, 'base64url');
      const expected = signatureOf(data);
      return given.length === expected.length && timingSafeEqual(given, expected)
        ? JSON.parse(Buffer.from(data, 'base64url').toString()) as QuoteClaims : null;
    },
  };
}

export function discountPermits(key: Uint8Array, ledger: Ledger, now: () => number): Permits {
  const permitKey = keyFor(key, 'permit');
  const store = { consume: (id: string, until: number) => ledger.enter(`spent:${id}`, true, until) };
  return {
    issue: (visitorId, { name: toolName, arguments: args }) => issueApprovalToken(
      { toolName, arguments: args, visitorId, expiresAt: now() + PERMIT_LIFETIME_MS }, permitKey, { now },
    ),
    spend: async (permit, visitorId, { name: toolName, arguments: args }) => {
      await verifyApprovalToken(permit, { toolName, arguments: args, visitorId }, { key: permitKey, store, now });
    },
  };
}
