import type { Hint } from '../engine/hint';
import type { Difficulty, GameKind, GridString, Puzzle } from '../engine/types';

export type WorkerRequest =
  | { id: number; type: 'generate'; kind: GameKind; difficulty: Difficulty; seed?: number; budgetMs?: number }
  | { id: number; type: 'hint'; puzzle: Puzzle; values: GridString; selected?: number };

export type WorkerResponse =
  | { id: number; type: 'progress'; attempt: number }
  | { id: number; type: 'result'; payload: Puzzle | Hint }
  | { id: number; type: 'error'; message: string };

/** Časový limit generování, po kterém se použije předgenerovaná banka. */
export const GENERATE_BUDGET_MS = 2500;
