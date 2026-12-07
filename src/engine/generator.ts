import { gridToString, puzzleId } from './grid';
import { logicSolve, ratePuzzle, tierRange } from './rating';
import { createRng } from './rng';
import { hasUniqueSolution, randomSolution } from './solver';
import type { Difficulty, Puzzle } from './types';

export interface GenerateOptions {
  seed?: number;
  /** Časový rozpočet v ms; po vypršení generátor vrátí null (volající použije zálohu). */
  timeBudgetMs?: number;
  now?: () => number;
  onAttempt?: (attempt: number) => void;
  debug?: (msg: string) => void;
}

const defaultNow = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Minimální počet zadaných čísel, u kterého generátor přestane odebírat. */
const GIVEN_FLOOR: Record<Difficulty, [number, number]> = {
  easy: [36, 42],
  medium: [29, 33],
  hard: [21, 25],
  expert: [0, 0],
  diabolic: [0, 0],
};

/**
 * Klasický generátor: náhodné plné řešení → symetrické odebírání čísel.
 * Pro nižší úrovně se odebírá jen tehdy, když hádanka zůstane řešitelná technikami
 * do cílové úrovně (logické vyřešení zároveň dokazuje jednoznačnost);
 * pro nejvyšší úrovně se hlídá jednoznačnost řešičem.
 */
export function generateClassic(difficulty: Difficulty, opts: GenerateOptions = {}): Puzzle | null {
  const rng = createRng(opts.seed);
  const now = opts.now ?? defaultNow;
  const deadline = now() + (opts.timeBudgetMs ?? 2500);
  const [minTier, maxTier] = tierRange('classic', difficulty);
  // Snadná/Střední: odebírat jen při zachování řešitelnosti technikami do cílové úrovně.
  // Těžší: odebírat až do minimální hádanky a pak případně čísla vracet (viz níže) – rychlejší.
  const logicCap = maxTier <= 2 ? maxTier : 0;
  let attempt = 0;

  do {
    attempt++;
    opts.onAttempt?.(attempt);
    const solution = randomSolution(rng);
    const grid = solution.slice();
    const pairs: number[][] = [];
    for (let i = 0; i < 40; i++) pairs.push([i, 80 - i]);
    pairs.push([40]);
    rng.shuffle(pairs);
    const [lo, hi] = GIVEN_FLOOR[difficulty];
    const floor = lo + rng.int(hi - lo + 1);
    let count = 81;

    for (const pair of pairs) {
      if (count - pair.length < floor) continue;
      for (const c of pair) grid[c] = 0;
      const ok = logicCap
        ? logicSolve(grid, undefined, { maxTier: logicCap }).solved
        : hasUniqueSolution(grid);
      if (ok) count -= pair.length;
      else for (const c of pair) grid[c] = solution[c];
      if (now() > deadline) break;
    }
    if (now() > deadline && attempt > 1) break;

    let rating = ratePuzzle(grid);
    // Příliš těžká (typicky po odebírání bez omezení) → vracet čísla do buněk, kde logika uvízla.
    for (let k = 0; rating.maxTier > maxTier && k < 8; k++) {
      const stuck = logicSolve(grid, undefined, { maxTier }).state;
      const empty: number[] = [];
      for (let i = 0; i < 81; i++) if (!stuck.grid[i]) empty.push(i);
      if (!empty.length) break;
      const c = rng.pick(empty);
      grid[c] = solution[c];
      rating = ratePuzzle(grid);
    }
    if (rating.maxTier >= minTier && rating.maxTier <= maxTier) {
      const givens = gridToString(grid);
      return {
        id: puzzleId(givens),
        kind: 'classic',
        difficulty,
        givens,
        solution: gridToString(solution),
        rating,
        source: 'generated',
        seed: rng.seed,
      };
    }
  } while (now() < deadline);
  return null;
}
