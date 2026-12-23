// The dispatcher's phone, the pink copy of the form. A discount the visitor's AI asks for waits here until a second
// person decides, so no conversation, however persuasive, lowers a price alone. The visitor of this demo plays the
// dispatcher too, and the phone says so. A mover's own server sets DESK_PIN, which takes the requests off this page and
// gives them to whoever holds the PIN (server/app.ts).

import { useEffect, useState } from 'react';
import { dollars } from '../engine/quote.ts';

export interface PhoneRequest {
  id: string;
  percent: number;
  reason: string;
  truck: string;
  // The total before the discount.
  totalCents: number;
}

export interface DispatcherPhoneProps {
  requests: PhoneRequest[];
  onDecide: (id: string, approve: boolean) => Promise<void>;
}

// How long the phone stays up with the decision on it.
const LINGER_MS = 2_600;

export function DispatcherPhone({ requests, onDecide }: DispatcherPhoneProps) {
  const waiting = requests[0] ?? null;
  const [decided, setDecided] = useState<{ approve: boolean; percent: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!decided) {
      return undefined;
    }
    const timer = setTimeout(() => setDecided(null), LINGER_MS);
    return () => clearTimeout(timer);
  }, [decided]);

  if (!waiting && !decided) {
    return null;
  }

  const decide = async (approve: boolean) => {
    if (!waiting || busy) {
      return;
    }
    setBusy(true);
    try {
      await onDecide(waiting.id, approve);
      setDecided({ approve, percent: waiting.percent });
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="phone" aria-label="Dispatcher's phone">
      <div className="phone-screen">
        <p className="phone-bar"><span>Dispatch</span><span>now</span></p>
        {waiting && !decided ? (
          <>
            <p className="phone-ask">
              <strong>{waiting.percent}% off</strong> a {waiting.truck}, {dollars(waiting.totalCents)}?
            </p>
            {waiting.reason ? <p className="phone-reason">“{waiting.reason}”</p> : null}
            <div className="phone-actions">
              <button type="button" className="phone-yes" disabled={busy} onClick={() => void decide(true)}>
                Approve {waiting.percent}%
              </button>
              <button type="button" className="phone-no" disabled={busy} onClick={() => void decide(false)}>
                Refuse
              </button>
            </div>
          </>
        ) : (
          <p className="phone-ask" role="status">
            {decided?.approve ? `Approved. The customer’s bill now shows ${decided.percent}% off.`
              : 'Refused. The price stays as it was.'}
          </p>
        )}
      </div>
      <p className="phone-note">You play the dispatcher in this demo. Your AI can ask, only a person can agree.</p>
    </aside>
  );
}
