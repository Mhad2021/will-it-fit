// The chat beside the truck, the white copy of the form: AI Connect's own inline module, on the visitor's own AI
// account, with the page's tools. The page adds what only it knows: a greeting for a visitor an AI assistant sent, the
// details of a booking on its approval card, and the picture of the truck their AI looked at.

import type { ReactNode, Ref } from 'react';
import type { AiConnect, ApprovalPolicy, ToolCall, ToolSource } from '@tensorpass/aiconnect';
import { AiChatInline, AiConnectProvider } from '@tensorpass/aiconnect-react';
import type { AiModuleHandle, ChatTurn } from '@tensorpass/aiconnect-react';
import { dollars } from '../engine/quote.ts';
import type { LoadStore } from '../engine/store.ts';
import { SUGGESTIONS } from '../tools/suggestions.ts';
import { SYSTEM } from '../tools/system.ts';
import type { Arrival } from './arrival.ts';
import { greeting } from './arrival.ts';
import { dayText } from './billLines.ts';
import type { Pictures } from './lens.ts';

const TOOL_LABELS: Record<string, string> = {
  add_items: 'Loading the truck',
  remove_items: 'Taking things off',
  check_fit: 'Measuring',
  look_at_truck: 'Looking at the truck',
  set_trip: 'Writing down the trip',
  get_quote: 'Reading the bill',
  hold_truck: 'Hold this truck',
  ask_for_discount: 'Ask the dispatcher for a discount',
};

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

// What the visitor agrees to, from the bill rather than from the model's words.
function ApprovalCardDetails({ call, store }: { call: ToolCall; store: LoadStore }) {
  const { plan, quote } = store.get();
  const { date, window: time, percent } = call.arguments;
  return (
    <p className="chat-details">
      {call.name === 'ask_for_discount' ? (
        <>{Number(percent)}% off {dollars(quote.totalCents)}, for the dispatcher to decide.</>
      ) : (
        <>{plan.truck.name}, {dayText(text(date))}{time ? `, ${text(time)}` : ''}, {dollars(quote.totalCents)}</>
      )}
    </p>
  );
}

// The pictures of the truck the visitor's AI received in this turn.
function Seen({ turn, pictures }: { turn: ChatTurn; pictures: Pictures }) {
  const seen = turn.tools.flatMap(({ call }, index) => ({ key: `${index} ${call.id}`, url: pictures.of(call.id) }));
  return seen.map(({ key, url }) => url && (
    <figure key={key} className="polaroid">
      <img src={url} alt="The truck as your AI saw it" width="1024" height="768" />
      <figcaption>What your AI sees</figcaption>
    </figure>
  ));
}

export interface ChatProps {
  client: AiConnect;
  store: LoadStore;
  tools: ToolSource;
  approval: ApprovalPolicy;
  pictures: Pictures;
  arrival: Arrival | null;
  // The replay's instructions differ from the live chat's, so the SDK keeps their conversations apart.
  replay: number | null;
  footer: ReactNode;
  ref: Ref<AiModuleHandle>;
}

export function Chat({ client, store, tools, approval, pictures, arrival, replay, footer, ref }: ChatProps) {
  return (
    <AiConnectProvider client={client} locale="en">
      <AiChatInline ref={ref} className="chat" credit attachments={{}} title={replay === null ? 'Ask what fits' : 'Replay'}
        intro={greeting(arrival)} placeholder="Say what you’re moving" suggestions={replay === null ? SUGGESTIONS : []}
        system={replay === null ? SYSTEM : `${SYSTEM}\n\nReplay ${replay}`} tools={tools} toolLabels={TOOL_LABELS}
        approval={approval} approvalDetails={(call) => <ApprovalCardDetails call={call} store={store} />}
        renderToolResults={(turn) => <Seen turn={turn} pictures={pictures} />} footer={footer} analytics="fit" />
    </AiConnectProvider>
  );
}
