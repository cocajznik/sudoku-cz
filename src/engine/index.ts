import { pickFromBank, type PuzzleBank } from './bank';
import { generateClassic, type GenerateOptions } from './generator';
import { generateKiller } from './killerGenerator';
import { createRng } from './rng';
import type { Difficulty, GameKind, Puzzle } from './types';

export * from './types';
export { findHint, revealCell, type Hint } from './hint';
export { combinations, restrictSum } from './killer';
export { countSolutions, hasUniqueSolution, searchSolutions, solve } from './solver';
export { costRange, fitsDifficulty, hardestCost, logicSolve, ratePuzzle } from './rating';
export { techniqueName, TECHNIQUES } from './techniques';

/**
 * Vygeneruje hádanku; když se to nepodaří v časovém limitu, sáhne do banky.
 * Banka se předává zvenku (worker ji načítá líně), aby engine nezávisel na velkém JSON.
 */
export function generatePuzzle(
  kind: GameKind,
  difficulty: Difficulty,
  opts: GenerateOptions & { bank?: PuzzleBank } = {},
): Puzzle | null {
  const gen = kind === 'killer' ? generateKiller : generateClassic;
  const p = gen(difficulty, opts);
  if (p) return p;
  if (opts.bank) return pickFromBank(opts.bank, kind, difficulty, createRng(opts.seed));
  return null;
}
