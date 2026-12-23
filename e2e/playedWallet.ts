// A wallet for the tests, as AI Wallet places it in every page: it connects at once and answers each chat with the
// next line of the test's script. It keeps what each chat sent it, so a test reads what the visitor's model received.

import type { Page } from '@playwright/test';

export interface PlayedLine {
  text?: string;
  calls?: { name: string; arguments: Record<string, unknown> }[];
}

export interface PlayedMessage {
  role: string;
  content: string | { type: string; text?: string; url?: string }[];
}

interface PlayedWindow extends Window {
  playedChats: { messages: PlayedMessage[]; tools?: { name: string }[] }[];
}

export async function playWallet(page: Page, lines: PlayedLine[], provider = 'ChatGPT'): Promise<void> {
  await page.addInitScript(({ script, providerName }) => {
    const chats: unknown[] = [];
    const link = {
      connected: true, providerName, model: 'played-model', reads: { image: true, pdf: true }, toolImages: true,
    };
    // A page that loads again goes on with the script where the page before it stopped.
    const next = () => {
      const at = Number(sessionStorage.getItem('played:at') ?? 0);
      sessionStorage.setItem('played:at', String(at + 1));
      return script[at] ?? { text: 'Nothing left to play.' };
    };
    const chat = (params: unknown, onEvent?: (event: unknown) => void) => {
      chats.push(params);
      const { text = '', calls = [] } = next();
      onEvent?.({ kind: 'start', providerName, model: link.model });
      if (text) {
        onEvent?.({ kind: 'text', delta: text });
      }
      const toolCalls = calls.map((call, index) => ({ id: `played-${chats.length}-${index}`, ...call }));
      return {
        message: { role: 'assistant', content: text, ...(toolCalls.length ? { toolCalls } : {}) },
        finishReason: toolCalls.length ? 'toolCalls' : 'stop',
        model: link.model,
      };
    };
    Object.assign(window, {
      playedChats: chats,
      aiwallet: {
        isAIWallet: true,
        host: 'extension',
        onLink: () => () => undefined,
        request: async (method: string, params: unknown, onEvent?: (event: unknown) => void) => {
          if (method === 'chat') {
            return chat(params, onEvent);
          }
          return method === 'status' || method === 'connect' ? link : {};
        },
      },
    });
  }, { script: lines, providerName: provider });
}

// The messages the visitor's model received in its last chat.
export async function received(page: Page): Promise<PlayedMessage[]> {
  return page.evaluate(() => (window as unknown as PlayedWindow).playedChats.at(-1)?.messages ?? []);
}

export async function say(page: Page, words: string): Promise<void> {
  const field = page.locator('.chat .aic-field-input');
  await field.fill(words);
  await field.press('Enter');
}
