// Runs the replay: it asks the recorded questions one after the other through the chat, waits for each answer, for the
// truck to stand still and for the dispatcher to decide, and leaves the visitor's own clicks to the visitor. A viewer
// who stops an answer or asks something else meanwhile has seen enough, so the replay ends there.
//
// Each run is a visitor of its own at the mover's desk, with a conversation of its own. Whatever it leaves behind, such
// as a request the dispatcher never answered, stays with it.

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { AiConnect } from '@tensorpass/aiconnect';
import type { AiModuleHandle } from '@tensorpass/aiconnect-react';
import type { Desk } from '../desk/desk.ts';
import type { TruckView } from '../engine/contract.ts';
import { NO_TRIP } from '../engine/quote.ts';
import type { LoadStore, SavedLoad } from '../engine/store.ts';
import { replayClient, scriptedSession } from './replayClient.ts';
import { replayScenes } from './replayScript.ts';

// How long a viewer gets to take in an answer before the next question.
const READING_MS = 1_900;
const OPENING_MS = 700;

export interface ReplayParts {
  client: AiConnect;
  store: LoadStore;
  desk: Pick<Desk, 'welcome'>;
  view: RefObject<TruckView | null>;
  chat: RefObject<AiModuleHandle | null>;
  // Whether a request waits for the dispatcher.
  waiting: () => boolean;
}

const pause = (ms: number) => new Promise<void>((resolve) => {
  setTimeout(resolve, ms);
});

interface Replay {
  // The moment it began, which no other run of this tab shares, before a reload or after it.
  run: number;
  client: AiConnect;
  start: (signal: AbortSignal) => Promise<void>;
}

// One run of the replay, with a client whose model is the script.
function createReplay(parts: ReplayParts): Replay {
  const { client, store, view, chat, waiting } = parts;
  const scenes = replayScenes(store, new Date());
  // The question under way, whose answer is spoken to its end or cut short.
  let current: { question: string; end: (whole: boolean) => void } | null = null;
  const session = scriptedSession(scenes, {
    onAsked: (question) => question !== current?.question && current?.end(false),
    onAnswered: () => current?.end(true),
    onStopped: () => current?.end(false),
  });
  const answered = (question: string) => new Promise<boolean>((end) => {
    current = { question, end };
    chat.current?.ask(question);
  });
  const start = async (signal: AbortSignal) => {
    await pause(OPENING_MS);
    for (const { question } of scenes) {
      while ((waiting() || session.speaking()) && !signal.aborted) {
        await pause(200);
      }
      if (signal.aborted) {
        return;
      }
      // The question before may have left the camera where the visitor's AI looked from.
      view.current?.look('home');
      if (!await answered(question)) {
        return;
      }
      current = null;
      await view.current?.settled();
      await pause(READING_MS);
    }
  };
  return { run: Date.now(), client: replayClient(client, session), start };
}

// Starts a run once its chat is on the page, and says when it is over.
function useRun(replay: Replay | null): boolean {
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (!replay) {
      return undefined;
    }
    const leaving = new AbortController();
    void replay.start(leaving.signal).then(() => {
      if (!leaving.signal.aborted) {
        setOver(replay.run);
      }
    });
    return () => leaving.abort();
  }, [replay]);
  return replay !== null && over === replay.run;
}

// The replay as the page uses it. It begins with an empty truck, and `own` holds the visitor's own load until it is over
// and gives it back.
export function useReplay(parts: ReplayParts) {
  const { store, desk } = parts;
  const [replay, setReplay] = useState<Replay | null>(null);
  const over = useRun(replay);
  const own = useRef<SavedLoad | null>(null);
  const start = () => {
    own.current ??= store.save();
    store.clear();
    store.setTrip(NO_TRIP);
    desk.welcome(crypto.randomUUID());
    setReplay(createReplay(parts));
  };
  const leave = () => {
    const mine = own.current;
    own.current = null;
    desk.welcome(store.session);
    setReplay(null);
    if (mine) {
      store.restore(mine);
    }
  };
  return { replay, over, own, start, leave };
}
