import { gridToString, puzzleId } from './grid';
import { costRange, hardestCost, logicSolve, ratePuzzle } from './rating';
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

/**
 * Rozmezí, odkud se losuje minimální počet zadaných čísel. U nižších úrovní se tím
 * dostává do souladu s běžnou praxí (snadná ~41, střední ~32, těžká ~29 zadaných);
 * expert a ďábelská odebírají až do minimální hádanky.
 */
const GIVEN_FLOOR: Record<Difficulty, [number, number]> = {
  easy: [38, 44],
  medium: [30, 34],
  hard: [27, 31],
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
  const [minCost, maxCost] = costRange('classic', difficulty);
  // Snadná až Těžká: odebírat jen při zachování řešitelnosti technikami do cílové ceny
  // (logické vyřešení zároveň dokazuje jednoznačnost).
  // Expert a výš: odebírat až do minimální hádanky a pak případně čísla vracet (viz níže) – rychlejší.
  const logicCap = maxCost <= 20 ? maxCost : 0;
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
        ? logicSolve(grid, undefined, { maxCost: logicCap }).solved
        : hasUniqueSolution(grid);
      if (ok) count -= pair.length;
      else for (const c of pair) grid[c] = solution[c];
      if (now() > deadline) break;
    }
    if (now() > deadline && attempt > 1) break;

    let rating = ratePuzzle(grid);
    // Příliš těžká (typicky po odebírání bez omezení) → vracet čísla do buněk, kde logika uvízla.
    for (let k = 0; hardestCost(rating) > maxCost && k < 12; k++) {
      const stuck = logicSolve(grid, undefined, { maxCost }).state;
      const empty: number[] = [];
      for (let i = 0; i < 81; i++) if (!stuck.grid[i]) empty.push(i);
      if (!empty.length) break;
      const c = rng.pick(empty);
      grid[c] = solution[c];
      rating = ratePuzzle(grid);
    }
    const cost = hardestCost(rating);
    if (cost >= minCost && cost <= maxCost) {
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
