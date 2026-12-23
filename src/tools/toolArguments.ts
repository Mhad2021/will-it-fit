// The arguments of a tool call, read by the tool itself. The schema tells a model what to send and nothing holds it to
// that, so a value outside it gets an answer that says how to put the call right.

import type { JsonSchema } from '@tensorpass/aiconnect';
import { MOST_OF_ONE, readNumber, refuseOthers } from '../engine/wanted.ts';

export type Args = Record<string, unknown>;

export function objectSchema(properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema {
  return { type: 'object', properties, required };
}

// Refuses an argument the tool does not have.
export function onlyKnown(args: Args, name: string, schema: JsonSchema): void {
  refuseOthers(args, Object.keys(schema.properties as object), `\`${name}\``);
}

// One of a few words, or the first of them when it is left out.
export function readChoice<T extends string>(value: unknown, name: string, choices: readonly T[]): T {
  if (value === undefined || value === null) {
    return choices[0];
  }
  const choice = choices.find((word) => word === value);
  if (choice === undefined) {
    throw new Error(`\`${name}\` is ${choices.join(', ')}. It was ${JSON.stringify(value)}.`);
  }
  return choice;
}

export function readText(value: unknown, name: string, most: number): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`\`${name}\` is a text of at most ${most} characters. It was ${JSON.stringify(value)}.`);
  }
  return value.trim().slice(0, most);
}

export const readCount = (value: unknown, name: string) => (
  value === undefined || value === null ? 1 : readNumber(value, name, { least: 1, most: MOST_OF_ONE, whole: true })
);
