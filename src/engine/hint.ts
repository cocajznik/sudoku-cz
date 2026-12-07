import { POPCOUNT, cellName, parseGrid } from './grid';
import { findNextStep, techniqueName } from './techniques';
import { applyStep, createLogicState } from './techniques/state';
import type { Puzzle, Step } from './types';

export type Hint =
  | { type: 'mistake'; cells: number[]; explanation: string }
  | {
      type: 'step';
      step: Step;
      techniqueName: string;
      tier: number;
      /** Kroky (eliminace kandidátů), které musí předcházet nalezení čísla. */
      prerequisites: { step: Step; techniqueName: string; tier: number }[];
    }
  | { type: 'reveal'; cell: number; digit: number; explanation: string }
  | { type: 'solved' };

/**
 * Najde další logický krok z aktuálního stavu hráče.
 * Poznámky hráče se ignorují – kandidáti se počítají znovu z vyplněných čísel.
 */
export function findHint(puzzle: Puzzle, values: string | ArrayLike<number>, selected?: number): Hint {
  const v = typeof values === 'string' ? parseGrid(values) : values;
  const sol = parseGrid(puzzle.solution);
  const wrong: number[] = [];
  let empty = 0;
  for (let i = 0; i < 81; i++) {
    if (!v[i]) empty++;
    else if (v[i] !== sol[i]) wrong.push(i);
  }
  if (wrong.length) {
    return {
      type: 'mistake',
      cells: wrong,
      explanation:
        wrong.length === 1
          ? `Buňka ${cellName(wrong[0])} obsahuje chybné číslo. Nejdřív ho oprav.`
          : `Některé buňky (${wrong.length}) obsahují chybná čísla. Nejdřív je oprav.`,
    };
  }
  if (!empty) return { type: 'solved' };

  const s = createLogicState(v, puzzle.cages);
  const prerequisites: { step: Step; techniqueName: string; tier: number }[] = [];
  for (let guard = 0; guard < 300; guard++) {
    const next = findNextStep(s);
    if (!next) break;
    if (next.step.placements.length) {
      return {
        type: 'step',
        step: next.step,
        techniqueName: next.technique.name,
        tier: next.technique.tier,
        prerequisites,
      };
    }
    prerequisites.push({
      step: next.step,
      techniqueName: techniqueName(next.technique.id),
      tier: next.technique.tier,
    });
    applyStep(s, next.step);
  }
  // Logika nestačí → odhalit buňku (vybranou, jinak tu s nejméně kandidáty).
  return revealCell(puzzle, v, selected, s.cand);
}

export function revealCell(
  puzzle: Puzzle,
  values: ArrayLike<number>,
  selected?: number,
  cand?: ArrayLike<number>,
): Hint {
  const sol = parseGrid(puzzle.solution);
  let cell = selected !== undefined && !values[selected] ? selected : -1;
  if (cell < 0) {
    let best = 99;
    for (let i = 0; i < 81; i++) {
      if (values[i]) continue;
      const c = cand ? POPCOUNT[cand[i]] || 9 : 9;
      if (c < best) {
        best = c;
        cell = i;
      }
    }
  }
  if (cell < 0) return { type: 'solved' };
  return {
    type: 'reveal',
    cell,
    digit: sol[cell],
    explanation: `Do buňky ${cellName(cell)} patří číslice ${sol[cell]}.`,
  };
}
