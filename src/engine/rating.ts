import { findNextStep, TECHNIQUE_BY_ID } from './techniques';
import { applyStep, createLogicState, type LogicState } from './techniques/state';
import type { Cage, Difficulty, GameKind, PuzzleRating, Step, TechniqueId } from './types';

export interface LogicResult {
  solved: boolean;
  maxTier: number;
  hardest: TechniqueId | null;
  score: number;
  stepCount: number;
  used: Partial<Record<TechniqueId, number>>;
  state: LogicState;
  steps?: Step[];
}

export interface LogicOptions {
  maxTier?: number;
  /** Nejvyšší povolená cena techniky (viz TECHNIQUES). */
  maxCost?: number;
  recordSteps?: boolean;
}

/** Řeší hádanku čistě logicky – vždy nejjednodušší dostupnou technikou. */
export function logicSolve(values: ArrayLike<number>, cages?: Cage[], opts: LogicOptions = {}): LogicResult {
  const s = createLogicState(values, cages);
  const res: LogicResult = {
    solved: false,
    maxTier: 0,
    hardest: null,
    score: 0,
    stepCount: 0,
    used: {},
    state: s,
    steps: opts.recordSteps ? [] : undefined,
  };
  for (let guard = 0; guard < 2000; guard++) {
    let empty = 0;
    for (let i = 0; i < 81; i++) {
      if (!s.grid[i]) {
        empty++;
        if (!s.cand[i]) return res; // spor
      }
    }
    if (!empty) {
      res.solved = true;
      return res;
    }
    const next = findNextStep(s, opts.maxTier ?? 5, opts.maxCost);
    if (!next) return res;
    const { step, technique } = next;
    applyStep(s, step);
    const n = (res.used[technique.id] ?? 0) + 1;
    res.used[technique.id] = n;
    res.score += n === 1 ? technique.cost : Math.ceil(technique.cost / 2);
    res.stepCount++;
    if (
      technique.tier > res.maxTier ||
      (technique.tier === res.maxTier && res.hardest && technique.cost > TECHNIQUE_BY_ID[res.hardest].cost)
    ) {
      res.maxTier = Math.max(res.maxTier, technique.tier);
      res.hardest = technique.id;
    }
    res.steps?.push(step);
  }
  return res;
}

export function ratePuzzle(givens: ArrayLike<number>, cages?: Cage[]): PuzzleRating {
  const r = logicSolve(givens, cages);
  if (!r.solved) return { maxTier: 6, hardest: 'guess', score: r.score + 1000 };
  return { maxTier: Math.max(1, r.maxTier), hardest: r.hardest ?? 'hidden-single', score: r.score };
}

/**
 * Obtížnost = nejtěžší technika, kterou hádanka vyžaduje (její „cena“ v TECHNIQUES),
 * u nižších úrovní navíc počet zadaných čísel (viz generátor).
 *
 * Sladěno s běžnými stupnicemi (Sudoku of the Day, HoDoKu, SudokuWiki):
 * snadná = jen skryté jedničky, střední = + jediný kandidát a ukazující skupiny, těžká = + dvojice,
 * expert = trojice a X-Wing, ďábelská = XY-Wing, Swordfish, barvení. Zkoušení (větvení)
 * nevyžaduje žádná úroveň.
 *
 * Killer: snadná = kombinace klecí, střední = + jednoduché vazby klec–jednotka a dvojice,
 * těžká = + pravidlo 45, expert = pravidlo 45 přes více řad, trojice, X-Wing.
 */
export const COST_RANGE: Record<GameKind, Partial<Record<Difficulty, [number, number]>>> = {
  classic: {
    easy: [0, 1],
    medium: [2, 12],
    hard: [10, 20],
    expert: [30, 70],
    diabolic: [80, 150],
  },
  killer: {
    easy: [0, 3],
    medium: [0, 15],
    hard: [16, 20],
    expert: [30, 70],
  },
};

export function costRange(kind: GameKind, d: Difficulty): [number, number] {
  return COST_RANGE[kind][d] ?? COST_RANGE[kind].expert!;
}

/** Cena nejtěžší potřebné techniky; hádanka vyžadující zkoušení = nekonečno. */
export function hardestCost(rating: PuzzleRating): number {
  if (rating.hardest === 'guess' || rating.maxTier >= 6) return Infinity;
  return TECHNIQUE_BY_ID[rating.hardest].cost;
}

/** Odpovídá hodnocení dané obtížnosti? */
export function fitsDifficulty(kind: GameKind, d: Difficulty, rating: PuzzleRating): boolean {
  const [lo, hi] = costRange(kind, d);
  const c = hardestCost(rating);
  return c >= lo && c <= hi;
}
