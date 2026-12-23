// What a drawing of a piece of furniture is given: the bench to build on, the size to fill, and what makes this one
// thing different from the next of its kind.

import type { Size } from '../../engine/contract.ts';
import type { Model } from './kit.ts';

export interface Look {
  // Which of its looks this one has, from 0. The same thing always has the same.
  number: number;
  pick: <T>(choices: readonly T[]) => T;
  kind: string;
  fragile: boolean;
}

export type Draw = (m: Model, size: Size, look: Look) => void;
