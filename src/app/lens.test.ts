import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolResultPart, ToolSource } from '@tensorpass/aiconnect';
import type { TruckView } from '../engine/contract.ts';
import { createLens, createPictures } from './lens.ts';

const answering = (result: string | ToolResultPart[]): ToolSource => ({
  listTools: async () => [], callTool: async () => result,
});

test('before the truck is on the page, a picture is refused with a reason and a look does nothing', async () => {
  const lens = createLens();
  lens.look('rear');
  await assert.rejects(lens.snapshot('rear'), /draws no 3D truck/);
});

test('once the truck is there, the tools reach it, and a look opens its curtain first', async () => {
  const lens = createLens();
  const looked: string[] = [];
  lens.attach({
    seal: (on: boolean) => looked.push(on ? 'shut' : 'open'),
    look: (angle: string) => looked.push(angle),
    snapshot: async (angle: string) => ({ url: 'data:image/jpeg;base64,AA', width: 4, height: 3, angle }),
  } as unknown as TruckView);
  lens.look('top');
  assert.deepEqual(looked, ['open', 'top']);
  assert.equal((await lens.snapshot('side')).angle, 'side');
});

test('the picture a tool gave the model is kept under the call, and a text answer keeps none', async () => {
  const pictures = createPictures();
  const url = 'data:image/jpeg;base64,AA';
  await pictures.watch(answering([{ type: 'text', text: '{}' }, { type: 'image', url }]))
    .callTool('look_at_truck', {}, { callId: 'one', images: true });
  await pictures.watch(answering('{}')).callTool('look_at_truck', {}, { callId: 'two' });
  assert.equal(pictures.of('one'), url);
  assert.equal(pictures.of('two'), null);
});

test('past twelve pictures the oldest gives way', async () => {
  const pictures = createPictures();
  const tools = pictures.watch(answering([{ type: 'image', url: 'data:image/jpeg;base64,AA' }]));
  for (let index = 0; index < 13; index += 1) {
    await tools.callTool('look_at_truck', {}, { callId: `call-${index}` });
  }
  assert.equal(pictures.of('call-0'), null);
  assert.ok(pictures.of('call-12'));
});
