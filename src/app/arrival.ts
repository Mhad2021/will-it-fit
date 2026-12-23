// Which AI assistant sent this visitor, and what the page says to them. Someone who arrives from ChatGPT most likely has
// a ChatGPT account, so they are the visitor AI Connect suits best: the chat can go on where they already are.
// The detection comes from the open list `ai-referrer-list`, which reads the referrer and the `utm_source` the
// assistants add to their links. Google's AI answers send a plain google.com referrer, so they cannot be told apart.

import { detectAISource } from 'ai-referrer-list';

export interface Arrival {
  // The assistant's name as people say it.
  name: string;
  // Whether AI Wallet can answer with an account of that assistant.
  answers: boolean;
}

const NAMES: Record<string, Arrival> = {
  chatgpt: { name: 'ChatGPT', answers: true },
  claude: { name: 'Claude', answers: true },
  gemini: { name: 'Gemini', answers: true },
  perplexity: { name: 'Perplexity', answers: false },
  copilot: { name: 'Copilot', answers: false },
};

// The assistants the list groups under `other_ai`, by the host it matched.
const OTHERS: Record<string, Arrival> = {
  'grok.com': { name: 'Grok', answers: true },
  'meta.ai': { name: 'Meta AI', answers: false },
  'chat.deepseek.com': { name: 'DeepSeek', answers: false },
  'chat.mistral.ai': { name: 'Le Chat', answers: false },
  'you.com': { name: 'You.com', answers: false },
  'phind.com': { name: 'Phind', answers: false },
  'poe.com': { name: 'Poe', answers: false },
};

export function arrivalOf(referrer: string, url: string): Arrival | null {
  const found = detectAISource({ referrer, url });
  if (!found) {
    return null;
  }
  return NAMES[found.provider] ?? OTHERS[found.match] ?? null;
}

// The heading of the empty chat.
export function greeting(arrival: Arrival | null): string {
  if (!arrival) {
    return 'Tell your own AI what you’re moving';
  }
  return arrival.answers ? `${arrival.name} sent you. Keep going with it here` : `${arrival.name} sent you here`;
}
