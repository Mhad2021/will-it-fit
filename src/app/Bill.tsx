// The bill of lading beside the truck, the yellow copy of a mover's form: where the move goes, what is on the truck
// and what it costs, typed in as the visitor's AI loads it. The cost of the AI is a line like any other, and it is
// zero, since the visitor's own account answers. A booking and an approved discount are stamped on it.

import type { ReactNode } from 'react';
import type { LoadPlan, Quote, Trip } from '../engine/contract.ts';
import { dollars } from '../engine/quote.ts';
import type { HeldTruck } from '../engine/store.ts';
import { billLines, dayText, pounds } from './billLines.ts';

export interface BillProps {
  plan: LoadPlan;
  trip: Trip;
  quote: Quote;
  hold: HeldTruck | null;
  approver: string | null;
  // Who pays for the AI's answers, such as `Claude answers on your own account`.
  answeredBy: string;
  // Where the price was worked out: on the mover's server, or in this page on a host without one.
  pricedBy: 'server' | 'page';
  pointed: string | null;
  onPoint: (uid: string | null) => void;
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="bill-field">
      <dt>{name}</dt>
      <dd>{children || <span className="bill-blank" role="img" aria-label="not given yet" />}</dd>
    </div>
  );
}

function TripFields({ trip, plan, quote }: Pick<BillProps, 'trip' | 'plan' | 'quote'>) {
  const loaded = plan.placements.length > 0;
  return (
    <dl className="bill-fields">
      <Field name="From">{trip.from}</Field>
      <Field name="To">{trip.to}</Field>
      <Field name="Move day">{trip.date ? dayText(trip.date) : null}</Field>
      <Field name="Truck">{loaded ? plan.truck.name.replace(' truck', '') : null}</Field>
      <Field name="Crew">{loaded ? `${quote.crew} people` : null}</Field>
    </dl>
  );
}

function Items({ plan, pointed, onPoint }: Pick<BillProps, 'plan' | 'pointed' | 'onPoint'>) {
  const lines = billLines(plan);
  if (lines.length === 0) {
    return <p className="bill-empty">Nothing loaded yet. Each thing you mention is typed here.</p>;
  }
  const pieces = plan.placements.length + plan.leftOut.length;
  return (
    <>
      <ul className="bill-items" aria-label="On the truck" tabIndex={0}>
        {lines.map(({ key, label, count, weight, uids, leftOut }) => (
          <li key={key} data-pointed={pointed !== null && uids.includes(pointed) ? '' : undefined}
            onPointerEnter={() => onPoint(uids[0])} onPointerLeave={() => onPoint(null)}>
            <span className="bill-count">{count}</span>
            <span className="bill-label">
              {label}
              {leftOut > 0 ? <em> {leftOut === count ? 'stays on the curb' : `${leftOut} on the curb`}</em> : null}
            </span>
            <span className="bill-weight">{pounds(weight)}</span>
          </li>
        ))}
      </ul>
      <p className="bill-sum">
        <span>{pieces} {pieces === 1 ? 'piece' : 'pieces'}, {Math.round(plan.usedCuFt)} cu ft</span>
        <span>{pounds(plan.weight)}</span>
      </p>
    </>
  );
}

function Money({ label, detail, amount }: { label: string; detail?: string; amount: string }) {
  return (
    <li>
      <span className="bill-label">{label}{detail ? <small>{detail}</small> : null}</span>
      <span className="bill-amount">{amount}</span>
    </li>
  );
}

function Charges({ quote, answeredBy }: Pick<BillProps, 'quote' | 'answeredBy'>) {
  return (
    <ul className="bill-charges" aria-label="Charges">
      {quote.lines.map(({ label, detail, cents }) => (
        <Money key={`${label} ${detail}`} label={label} detail={detail} amount={dollars(cents)} />
      ))}
      <Money label="AI cost to this site" detail={answeredBy} amount="$0.00" />
    </ul>
  );
}

// The box a form keeps for the office, where the booking and the discount are stamped.
function OfficeUse({ hold, quote, approver }: Pick<BillProps, 'hold' | 'quote' | 'approver'>) {
  return (
    <div className="bill-office" data-stamped={hold || quote.discountPercent > 0 ? '' : undefined} aria-live="polite">
      <span>Office use</span>
      {quote.discountPercent > 0 ? (
        <p className="stamp stamp-ok" key={`off-${quote.discountPercent}`}>
          {quote.discountPercent}% off<small>OK, {approver ?? 'dispatch'}</small>
        </p>
      ) : null}
      {hold ? (
        <p className="stamp stamp-held" key={hold.number}>
          Held<small>{dayText(hold.date)}, {hold.window}</small><small>{hold.number}</small>
        </p>
      ) : null}
    </div>
  );
}

export function Bill(props: BillProps) {
  const { plan, trip, quote, hold, approver, answeredBy, pricedBy, pointed, onPoint } = props;
  const loaded = plan.placements.length > 0;
  return (
    <section className="bill" aria-label="Bill of lading">
      <header className="bill-head">
        <h2>Bill of lading</h2>
        <p className="bill-number">{hold?.number ?? 'Not booked'}</p>
      </header>
      <TripFields trip={trip} plan={plan} quote={quote} />
      <Items plan={plan} pointed={pointed} onPoint={onPoint} />
      {loaded ? <Charges quote={quote} answeredBy={answeredBy} /> : null}
      <OfficeUse hold={hold} quote={quote} approver={approver} />
      <footer className="bill-total">
        <span>Total</span>
        <output>{loaded ? dollars(quote.totalCents) : '$0.00'}</output>
      </footer>
      <p className="bill-note">
        {pricedBy === 'server' ? 'Priced by the mover’s server, never by the AI.'
          : 'Example rates, worked out in this page. The AI cannot set a price.'}
      </p>
    </section>
  );
}
