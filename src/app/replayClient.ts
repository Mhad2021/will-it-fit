// The replay: a recorded conversation for a visitor who has no AI account at hand. Only the model is a script. The
// chat module, the tool loop, the approval cards, the dispatcher, the packing and the prices are the real ones, and
// each scripted answer reads its numbers from the load, so the replay cannot say something that did not happen.
//
// The replay is a client of its own over the page's real one: it answers as connected, with a session that follows
// the script, and leaves everything else to the client below it. Nothing of it reaches AI Wallet or a provider.

import type { AiConnect, ChatMessage, ChatRequest, ChatResponse, ConnectionState, ProviderSession, ToolCall }
  from '@tensorpass/aiconnect';

export const REPLAY_NAME = 'a recording';

// What the scripted model does at one step of its answer: the words it writes and the tools it then asks for.
export interface Line {
  text?: string;
  calls?: { name: string; arguments: Record<string, unknown> }[];
}

// One question of the visitor, and what the model does step by step. A step is read once its turn comes, when the
// tools before it have run, and hears whether they sent the model a picture.
export interface Scene {
  question: string;
  steps: ((pictured: boolean) => Line)[];
}

export const OFF_SCRIPT = 'This is a recording, so I can only follow my script. Connect your own AI to ask me '
  + 'anything.';

// Where the conversation stands: the visitor's question of the last turn, and the answers the model gave it so far.
export function placeOf(messages: ChatMessage[]): { question: string; step: number } {
  const asked = messages.findLastIndex((message) => message.role === 'user');
  const { content } = messages[asked] ?? { content: '' };
  const question = typeof content === 'string' ? content
    : content.map((part) => (part.type === 'text' ? part.text : '')).join('');
  return { question, step: messages.slice(asked + 1).filter((message) => message.role === 'assistant').length };
}

// A browser without 3D graphics has no picture to send.
const pictured = (messages: ChatMessage[]) => messages.some(({ content }) => (
  Array.isArray(content) && content.some(({ type }) => type === 'image')
));

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => {
    clearTimeout(timer);
    reject(signal!.reason);
  };
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', stop);
    resolve();
  }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

export interface Pace {
  // Before the first word of each step, and between words, in milliseconds.
  think: number;
  word: number;
}

const TALKING: Pace = { think: 650, word: 34 };

async function speak(text: string, request: ChatRequest, pace: Pace): Promise<void> {
  for (const word of text.match(/\S+\s*/g) ?? []) {
    request.onText?.(word);
    await wait(pace.word, request.signal);
  }
}

export interface ScriptOptions {
  pace?: Pace;
  // Called as the model hears a question, with null for one that is not in the script.
  onAsked?: (question: string | null) => void;
  // Called once the last step of a question's answer is spoken, so the replay asks the next one.
  onAnswered?: (question: string) => void;
  // Called when the viewer stops the model as it speaks.
  onStopped?: () => void;
}

// The scripted model, which also says whether it speaks at the moment.
export type ScriptedSession = ProviderSession & { speaking: () => boolean };

// A session that answers each question of the script with its steps, and any other question with `OFF_SCRIPT`. The
// question the model receives is wrapped by the SDK's guards, so it is found inside the message.
export function scriptedSession(scenes: Scene[], options: ScriptOptions = {}): ScriptedSession {
  const { pace = TALKING, onAsked, onAnswered, onStopped } = options;
  let calls = 0;
  let speaking = 0;
  const answer = async (request: ChatRequest): Promise<ChatResponse> => {
    const { question, step } = placeOf(request.messages);
    const scene = scenes.find((candidate) => question.includes(candidate.question));
    if (step === 0) {
      onAsked?.(scene?.question ?? null);
    }
    const line = scene ? scene.steps[step]?.(pictured(request.messages)) ?? {} : { text: OFF_SCRIPT };
    await wait(pace.think, request.signal);
    request.onStart?.({ providerName: REPLAY_NAME, model: 'script' });
    await speak(line.text ?? '', request, pace);
    const toolCalls: ToolCall[] = (line.calls ?? []).map((call) => {
      calls += 1;
      return { id: `replay-${calls}`, name: call.name, arguments: call.arguments };
    });
    if (scene && toolCalls.length === 0) {
      onAnswered?.(scene.question);
    }
    return {
      message: { role: 'assistant', content: line.text ?? '', ...(toolCalls.length ? { toolCalls } : {}) },
      finishReason: toolCalls.length ? 'toolCalls' : 'stop',
      model: 'script',
    };
  };
  return {
    providerId: 'replay',
    model: 'script',
    speaking: () => speaking > 0,
    chat: async (request) => {
      speaking += 1;
      try {
        return await answer(request);
      } catch (error) {
        onStopped?.();
        throw error;
      } finally {
        speaking -= 1;
      }
    },
  };
}

export function replayClient(client: AiConnect, session: ProviderSession): AiConnect {
  const state: ConnectionState = {
    status: 'connected', providerName: REPLAY_NAME, session, reads: { image: true, pdf: false }, toolImages: true,
  };
  const still = async () => undefined;
  return Object.create(client, {
    state: { get: () => state },
    subscribe: { value: () => () => undefined },
    settledState: { value: async () => state },
    connect: { value: still },
    disconnect: { value: still },
    signIn: { value: still },
    signOut: { value: still },
    planAccess: { value: () => null },
  }) as AiConnect;
}
