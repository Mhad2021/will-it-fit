import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runConversation } from '@tensorpass/aiconnect';
import type { ChatMessage, ToolSource } from '@tensorpass/aiconnect';
import { OFF_SCRIPT, placeOf, scriptedSession } from './replayClient.ts';
import type { Scene } from './replayClient.ts';

const FAST = { pace: { think: 0, word: 0 } };

const SCENES: Scene[] = [{
  question: 'Two boxes please',
  steps: [
    () => ({ text: 'Loading them.', calls: [{ name: 'add_items', arguments: { count: 2 } }] }),
    () => ({ text: 'Two boxes are on the truck.' }),
  ],
}];

const conversation = (question: string): ChatMessage[] => [
  { role: 'system', content: 'You load a truck.' }, { role: 'user', content: question },
];

test('the script runs through the SDK\'s own tool loop, and the tool it asks for really runs', async () => {
  const asked: unknown[] = [];
  const tools: ToolSource = {
    listTools: async () => [{ name: 'add_items', description: 'Adds', inputSchema: { type: 'object' } }],
    callTool: async (name, args) => {
      asked.push([name, args]);
      return 'added';
    },
  };
  const answered: string[] = [];
  const messages = await runConversation({
    session: scriptedSession(SCENES, { ...FAST, onAnswered: (question) => answered.push(question) }),
    messages: conversation('Two boxes please'), tools,
  });
  assert.deepEqual(asked, [['add_items', { count: 2 }]]);
  assert.deepEqual(answered, ['Two boxes please']);
  assert.match(JSON.stringify(messages), /Two boxes are on the truck\./);
});

test('a step hears whether the tools before it sent a picture', async () => {
  const seen: boolean[] = [];
  const session = scriptedSession([{ question: 'Show me', steps: [
    () => ({ calls: [{ name: 'look_at_truck', arguments: {} }] }),
    (pictured) => ({ text: `${seen.push(pictured)}` }),
  ] }], FAST);
  const text = { type: 'text' as const, text: 'A sofa by the cab.' };
  const image = { type: 'image' as const, url: 'data:image/jpeg;base64,AA==' };
  for (const content of [[text, image], 'A sofa by the cab.']) {
    await session.chat({ messages: [
      ...conversation('Show me'),
      { role: 'assistant', content: '', toolCalls: [{ id: '1', name: 'look_at_truck', arguments: {} }] },
      { role: 'tool', toolCallId: '1', name: 'look_at_truck', content },
    ] });
  }
  assert.deepEqual(seen, [true, false]);
});

test('a question the script does not hold is told so, and is never answered as if a model had', async () => {
  const messages = await runConversation({
    session: scriptedSession(SCENES, FAST), messages: conversation('What is the capital of France?'),
  });
  assert.match(JSON.stringify(messages), new RegExp(OFF_SCRIPT.slice(0, 30)));
});

test('stopping the answer stops the script, and the replay hears of it', async () => {
  const stop = new AbortController();
  const heard: (string | null)[] = [];
  const session = scriptedSession(SCENES, { pace: { think: 50, word: 0 }, onAsked: (question) => heard.push(question),
    onStopped: () => heard.push('stopped') });
  const running = session.chat({ messages: conversation('Two boxes please'), signal: stop.signal });
  assert.ok(session.speaking());
  stop.abort(new Error('stopped by the visitor'));
  await assert.rejects(running, /stopped by the visitor/);
  assert.ok(!session.speaking());
  await scriptedSession(SCENES, { ...FAST, onAsked: (question) => heard.push(question) })
    .chat({ messages: conversation('And my cat?') });
  assert.deepEqual(heard, ['Two boxes please', 'stopped', null]);
});

test('the step is counted from the visitor\'s last question', () => {
  const messages: ChatMessage[] = [
    ...conversation('First'), { role: 'assistant', content: 'one' }, { role: 'user', content: 'Second' },
    { role: 'assistant', content: 'two' },
  ];
  assert.deepEqual(placeOf(messages), { question: 'Second', step: 1 });
});
