// The page: the truck in the middle, the chat on its left, the bill on its right and the dispatcher's phone over the
// dock when a request waits. It holds what the parts share and nothing the store already knows: the thing pointed at, the
// replay that runs, and which sheet is open on a small screen.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { AiConnect, ConnectionState } from '@tensorpass/aiconnect';
import type { AiModuleHandle } from '@tensorpass/aiconnect-react';
import type { Desk, DeskRequest } from '../desk/desk.ts';
import type { TruckView } from '../engine/contract.ts';
import { dollars } from '../engine/quote.ts';
import type { LoadStore } from '../engine/store.ts';
import { approvalFor } from '../tools/approval.ts';
import { createPageTools } from '../tools/pageTools.ts';
import { About } from './About.tsx';
import type { Arrival } from './arrival.ts';
import { Bill } from './Bill.tsx';
import { Chat } from './Chat.tsx';
import { DispatcherPhone } from './DispatcherPhone.tsx';
import { keep } from './kept.ts';
import type { Lens, Pictures } from './lens.ts';
import { SDK_URL, SOURCE_URL } from './site.ts';
import { Stage } from './Stage.tsx';
import type { Film } from './Stage.tsx';
import { useReplay } from './useReplay.ts';

export interface AppProps {
  client: AiConnect;
  store: LoadStore;
  desk: Desk;
  lens: Lens;
  pictures: Pictures;
  arrival: Arrival | null;
  film?: Film;
}

// Who answers the chat and so pays for the AI, as the bill words it.
function answeredBy(state: ConnectionState, replaying: boolean): string {
  if (replaying) {
    return 'This replay uses no AI account';
  }
  return state.status === 'connected' ? `${state.providerName} answers on your own account`
    : 'Your own AI account answers';
}

function useRequests(desk: Desk): DeskRequest[] {
  const [requests, setRequests] = useState<DeskRequest[]>([]);
  useEffect(() => desk.watch(setRequests), [desk]);
  return requests;
}

function Links({ onAbout }: { onAbout: () => void }) {
  return (
    <nav className="links" aria-label="About this page">
      <a href={SDK_URL}>Built on AI Connect</a>
      <button type="button" onClick={onAbout}>How it works</button>
      <a href={SOURCE_URL}>Source</a>
    </nav>
  );
}

interface ChatFootProps {
  replaying: boolean;
  onReplay: () => void;
  onOwn: () => void;
}

function ChatFoot({ replaying, onReplay, onOwn }: ChatFootProps) {
  return replaying ? (
    <p className="chat-foot">A recording, no AI account is used. <button type="button" onClick={onOwn}>
      Use my own AI</button></p>
  ) : (
    <p className="chat-foot">No AI account here? <button type="button" onClick={onReplay}>Watch a replay</button></p>
  );
}

// What starts the replay under an empty truck, and what follows it once it is over.
function StageStart({ show, onReplay, onOwn }: { show: 'start' | 'again' | null; onReplay: () => void;
  onOwn: () => void; }) {
  if (show === 'start') {
    return (
      <div className="stage-start">
        <button type="button" className="start" onClick={onReplay}>Watch it load</button>
        <p>A one minute replay. No AI account needed.</p>
      </div>
    );
  }
  return show === 'again' ? (
    <div className="stage-start stage-again">
      <button type="button" className="start" onClick={onOwn}>Now use your own AI</button>
    </div>
  ) : null;
}

export function App({ client, store, desk, lens, pictures, arrival, film }: AppProps) {
  const load = useSyncExternalStore(store.subscribe, store.get);
  const connection = useSyncExternalStore((listener) => client.subscribe(listener), () => client.state);
  const requests = useRequests(desk);
  const [pointed, setPointed] = useState<string | null>(null);
  const [open, setOpen] = useState<'bill' | 'about' | null>(null);
  const chatPanel = useRef<HTMLElement>(null);
  const billPanel = useRef<HTMLElement>(null);
  const panels = useMemo(() => ({ left: chatPanel, right: billPanel }), []);
  const view = useRef<TruckView | null>(null);
  const chat = useRef<AiModuleHandle>(null);
  // What the replay reads at the moment it needs it.
  const waiting = useRef(requests);
  useEffect(() => {
    waiting.current = requests;
  }, [requests]);

  const tools = useMemo(() => pictures.watch(createPageTools({ store, view: lens, desk })), [pictures, store, lens, desk]);
  const approval = useMemo(() => approvalFor(desk, store), [desk, store]);
  const { replay, over, own, start, leave } = useReplay({ client, store, desk, view, chat,
    waiting: () => waiting.current.length > 0 });
  // The visitor's load stays in the tab, so a reload finds it. What a replay loads does not.
  useEffect(() => store.subscribe(() => keep(own.current ?? store.save())), [store, own]);

  const { plan, trip, quote, hold } = load;
  const loaded = plan.placements.length > 0;
  const point = (uid: string | null) => {
    setPointed(uid);
    lens.point(uid);
  };
  return (
    <main className="dock">
      <Stage store={store} lens={lens} panels={panels} viewRef={view} film={film} onHover={setPointed} />
      <h1 className="wordmark" data-painted={loaded ? undefined : ''}>Will it fit?</h1>
      <Links onAbout={() => setOpen('about')} />
      <StageStart show={over ? 'again' : loaded || replay ? null : 'start'} onReplay={start} onOwn={leave} />
      <section ref={chatPanel} className="panel-chat" data-replay={replay ? '' : undefined}>
        <Chat key={replay?.run ?? 'live'} ref={chat} client={replay?.client ?? client} store={store} tools={tools}
          approval={approval} pictures={pictures} arrival={arrival} replay={replay?.run ?? null}
          footer={<ChatFoot replaying={replay !== null} onReplay={start} onOwn={leave} />} />
      </section>
      <button type="button" className="bill-tab" aria-expanded={open === 'bill'}
        onClick={() => setOpen(open === 'bill' ? null : 'bill')}>Bill <output>{dollars(quote.totalCents)}</output></button>
      <aside ref={billPanel} className="panel-bill" data-open={open === 'bill' ? '' : undefined}>
        <Bill plan={plan} trip={trip} quote={quote} hold={hold} approver="Dana" pointed={pointed} onPoint={point}
          answeredBy={answeredBy(connection, replay !== null)} pricedBy={desk.where} />
      </aside>
      <DispatcherPhone requests={requests} onDecide={(id, approve) => desk.decide(id, approve)} />
      <About open={open === 'about'} desk={desk.where} onClose={() => setOpen(null)} />
    </main>
  );
}
