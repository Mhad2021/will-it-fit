import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalOf, greeting } from './arrival.ts';

const PAGE = 'https://will-it-fit.example/';

test('a visitor from ChatGPT is greeted by name, from the referrer or from the utm_source its links carry', () => {
  for (const arrival of [arrivalOf('https://chatgpt.com/', PAGE), arrivalOf('', `${PAGE}?utm_source=chatgpt.com`)]) {
    assert.deepEqual(arrival, { name: 'ChatGPT', answers: true });
    assert.equal(greeting(arrival), 'ChatGPT sent you. Keep going with it here');
  }
});

test('an assistant AI Wallet holds no account of is named without promising it can answer', () => {
  const arrival = arrivalOf('https://www.perplexity.ai/search', PAGE);
  assert.deepEqual(arrival, { name: 'Perplexity', answers: false });
  assert.equal(greeting(arrival), 'Perplexity sent you here');
});

test('an assistant the list groups with the others is named by its host', () => {
  assert.equal(arrivalOf('https://grok.com/chat', PAGE)?.name, 'Grok');
});

test('a search engine, another site and a direct visit get the plain heading', () => {
  for (const referrer of ['https://www.google.com/', 'https://news.ycombinator.com/', '']) {
    assert.equal(arrivalOf(referrer, PAGE), null);
  }
  assert.match(greeting(null), /^Tell your own AI/);
});
