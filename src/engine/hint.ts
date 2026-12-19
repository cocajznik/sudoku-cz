import { POPCOUNT, cellName, parseGrid } from './grid';
import { TECHNIQUE_BY_ID, findNextStep, techniqueName } from './techniques';
import { applyStep, cloneState, createLogicState, type LogicState } from './techniques/state';
import type { Puzzle, Step } from './types';

export type Hint =
  | { type: 'mistake'; cells: number[]; explanation: string }
  | {
      type: 'step';
      step: Step;
      techniqueName: string;
      tier: number;
      /** Jen ty kroky (eliminace kandidátů), bez kterých by číslo nevyšlo. */
      prerequisites: { step: Step; techniqueName: string; tier: number }[];
    }
  | { type: 'reveal'; cell: number; digit: number; explanation: string }
  | { type: 'solved' };

interface Chain {
  steps: Step[];
  final: Step;
}

const sameCells = (a: number[], b: number[]): boolean => a.length === b.length && a.every((c, i) => c === b[i]);

/** Tatáž úvaha: stejné buňky a aspoň jedna společná eliminace. */
function sameIdea(a: Step, b: Step): boolean {
  return (
    sameCells(a.focusCells, b.focusCells) &&
    a.eliminations.some((x) => b.eliminations.some((y) => x.cell === y.cell && x.digits & y.digits))
  );
}

/**
 * Přehraje kroky od daného stavu. Každý krok technika hledá znovu, takže vysvětlení i eliminace
 * odpovídají skutečným kandidátům. Vrací null, když některý krok (nebo závěr) už neplatí.
 */
function replay(from: LogicState, steps: Step[], final: Step): Chain | null {
  const s = cloneState(from);
  const out: Step[] = [];
  for (const old of steps) {
    const step = TECHNIQUE_BY_ID[old.technique].find(s, (x) => sameIdea(x, old));
    if (!step) return null;
    out.push(step);
    applyStep(s, step);
  }
  const { cell, digit } = final.placements[0];
  const end = TECHNIQUE_BY_ID[final.technique].find(s, (x) =>
    x.placements.some((p) => p.cell === cell && p.digit === digit),
  );
  return end && { steps: out, final: end };
}

/** Vynechá kroky, bez kterých závěr platí taky. Po výsledku už nejde odebrat žádný jednotlivý krok. */
function pruneChain(start: LogicState, steps: Step[], final: Step): Chain {
  let chain: Chain = { steps, final };
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = chain.steps.length - 1; i >= 0; i--) {
      const shorter = replay(start, chain.steps.filter((_, k) => k !== i), chain.final);
      if (shorter) {
        chain = shorter;
        changed = true;
      }
    }
  }
  return chain;
}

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
  const start = cloneState(s);
  const before: Step[] = [];
  for (let guard = 0; guard < 300; guard++) {
    const next = findNextStep(s);
    if (!next) break;
    if (next.step.placements.length) {
      const chain = pruneChain(start, before, next.step);
      return {
        type: 'step',
        step: chain.final,
        techniqueName: next.technique.name,
        tier: next.technique.tier,
        prerequisites: chain.steps.map((step) => ({
          step,
          techniqueName: techniqueName(step.technique),
          tier: TECHNIQUE_BY_ID[step.technique].tier,
        })),
      };
    }
    before.push(next.step);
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
