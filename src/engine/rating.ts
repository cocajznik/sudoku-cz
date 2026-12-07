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
    const next = findNextStep(s, opts.maxTier ?? 5);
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

/** Úroveň obtížnosti podle nejtěžší potřebné techniky. */
export function difficultyFor(kind: GameKind, rating: PuzzleRating): Difficulty {
  const t = rating.maxTier;
  if (kind === 'killer') {
    if (t <= 1) return 'easy';
    if (t === 2) return 'medium';
    if (t === 3) return 'hard';
    return 'expert';
  }
  if (t <= 1) return 'easy';
  if (t === 2) return 'medium';
  if (t === 3) return 'hard';
  if (t === 4) return 'expert';
  return 'diabolic';
}

/** Nejvyšší úroveň techniky, která ještě patří k dané obtížnosti. */
export function tierRange(kind: GameKind, d: Difficulty): [number, number] {
  const table: Record<Difficulty, [number, number]> =
    kind === 'killer'
      ? { easy: [1, 1], medium: [2, 2], hard: [3, 3], expert: [4, 6], diabolic: [4, 6] }
      : { easy: [1, 1], medium: [2, 2], hard: [3, 3], expert: [4, 4], diabolic: [5, 6] };
  return table[d];
}
