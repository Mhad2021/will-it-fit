// The tools' way to the truck on the page. The tools exist before the canvas does, and a page without 3D graphics
// never gets one, so they reach the view through this lens, which passes each call on to the view of that moment.
// Whoever looks through it, the visitor or their AI, wants to see the load, so the curtain opens first.
// This file also keeps the pictures the visitor's model asked for, under the id of the model's call, so the chat can
// show the visitor exactly what their AI saw.

import type { ToolCallOptions, ToolResultPart, ToolSource } from '@tensorpass/aiconnect';
import type { Snapshot, TruckView, ViewAngle } from '../engine/contract.ts';

export type Lens = Pick<TruckView, 'snapshot' | 'look' | 'point'> & { attach(view: TruckView | null): void };

export function createLens(): Lens {
  let view: TruckView | null = null;
  return {
    attach: (next) => {
      view = next;
    },
    look: (angle: ViewAngle) => {
      view?.seal(false);
      view?.look(angle);
    },
    point: (uid) => view?.point(uid),
    snapshot: (angle): Promise<Snapshot> => (view ? view.snapshot(angle)
      : Promise.reject(new Error('This page draws no 3D truck, so it has no picture of it.'))),
  };
}

export interface Pictures {
  // The tools, with every image they answer the model kept under the call's id.
  watch(tools: ToolSource): ToolSource;
  of(callId: string): string | null;
}

// A conversation asks for a handful of pictures, and each weighs about 100 KB, so the oldest give way past this many.
const KEPT = 12;

const imageOf = (result: string | ToolResultPart[]): string | null => (typeof result === 'string' ? null
  : result.find((part) => part.type === 'image')?.url ?? null);

export function createPictures(): Pictures {
  const kept = new Map<string, string>();
  const keep = (callId: string | undefined, url: string | null) => {
    if (!callId || !url) {
      return;
    }
    kept.set(callId, url);
    if (kept.size > KEPT) {
      kept.delete(kept.keys().next().value!);
    }
  };
  return {
    of: (callId) => kept.get(callId) ?? null,
    watch: (tools) => ({
      ...tools,
      listTools: (options) => tools.listTools(options),
      callTool: async (name: string, args: Record<string, unknown>, options?: ToolCallOptions) => {
        const result = await tools.callTool(name, args, options);
        keep(options?.callId, imageOf(result));
        return result;
      },
    }),
  };
}
