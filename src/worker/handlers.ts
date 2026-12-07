import { pickFromBank, type PuzzleBank } from '../engine/bank';
import { findHint, type Hint } from '../engine/hint';
import { generatePuzzle } from '../engine/index';
import { createRng } from '../engine/rng';
import type { Difficulty, GameKind, GridString, Puzzle } from '../engine/types';
import { GENERATE_BUDGET_MS } from './protocol';

let bankPromise: Promise<PuzzleBank> | undefined;
/** Banka se načte líně – jen když ji je opravdu potřeba. */
function loadBank(): Promise<PuzzleBank> {
  bankPromise ??= import('../data/bank.json').then((m) => m.default as PuzzleBank);
  return bankPromise;
}

export async function handleGenerate(
  kind: GameKind,
  difficulty: Difficulty,
  opts: { seed?: number; budgetMs?: number; onAttempt?: (n: number) => void } = {},
): Promise<Puzzle> {
  const seed = opts.seed ?? (Math.random() * 2 ** 32) >>> 0;
  const p = generatePuzzle(kind, difficulty, {
    seed,
    timeBudgetMs: opts.budgetMs ?? GENERATE_BUDGET_MS,
    onAttempt: opts.onAttempt,
  });
  if (p) return p;
  const fromBank = pickFromBank(await loadBank(), kind, difficulty, createRng(seed));
  if (fromBank) return fromBank;
  // Pro úroveň bez banky zkus znovu s delším limitem.
  const retry = generatePuzzle(kind, difficulty, { seed: seed + 1, timeBudgetMs: 20_000 });
  if (retry) return retry;
  throw new Error('Hádanku se nepodařilo vygenerovat.');
}

export function handleHint(puzzle: Puzzle, values: GridString, selected?: number): Hint {
  return findHint(puzzle, values, selected);
}
