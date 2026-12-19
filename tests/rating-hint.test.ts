import { describe, expect, it } from 'vitest';
import { generateClassic } from '../src/engine/generator';
import { gridToString, parseGrid } from '../src/engine/grid';
import { findHint } from '../src/engine/hint';
import { generateKiller } from '../src/engine/killerGenerator';
import { fitsDifficulty, logicSolve, ratePuzzle } from '../src/engine/rating';
import { solve } from '../src/engine/solver';
import { TECHNIQUE_BY_ID, applyStep, createLogicState } from '../src/engine/techniques';
import type { Puzzle, Step } from '../src/engine/types';
import { EASTER_MONSTER, EASY, EASY_SOLUTION } from './fixtures';

describe('hodnocení obtížnosti', () => {
  it('snadná hádanka vystačí s jedničkami', () => {
    const r = ratePuzzle(parseGrid(EASY));
    expect(r.maxTier).toBe(1);
    expect(fitsDifficulty('classic', 'easy', r)).toBe(true);
  });

  it('Easter Monster nepatří do žádné úrovně (bez zkoušení nevyřešitelná)', () => {
    const r = ratePuzzle(parseGrid(EASTER_MONSTER));
    expect(r.maxTier).toBe(6);
    expect(r.hardest).toBe('guess');
    for (const d of ['easy', 'medium', 'hard', 'expert', 'diabolic'] as const)
      expect(fitsDifficulty('classic', d, r)).toBe(false);
  });

  it('omezení maxTier zastaví logický řešič', () => {
    const p = generateClassic('diabolic', { seed: 2, timeBudgetMs: 20_000 })!;
    expect(logicSolve(parseGrid(p.givens), undefined, { maxTier: 2 }).solved).toBe(false);
    expect(logicSolve(parseGrid(p.givens), undefined, { maxTier: 5 }).solved).toBe(true);
  });

  it('skóre roste s obtížností', () => {
    const easy = generateClassic('easy', { seed: 3 })!;
    const hard = generateClassic('hard', { seed: 3, timeBudgetMs: 20_000 })!;
    expect(hard.rating.score).toBeGreaterThan(easy.rating.score);
  });
});

const puzzleFrom = (givens: string, solution: string): Puzzle => ({
  id: 'x',
  kind: 'classic',
  difficulty: 'easy',
  givens,
  solution,
  rating: { maxTier: 1, hardest: 'hidden-single', score: 0 },
  source: 'generated',
});

describe('nápověda', () => {
  const p = puzzleFrom(EASY, EASY_SOLUTION);

  it('vrátí logický krok s číslem odpovídajícím řešení', () => {
    const h = findHint(p, EASY);
    expect(h.type).toBe('step');
    if (h.type !== 'step') return;
    const pl = h.step.placements[0];
    expect(pl.digit).toBe(Number(EASY_SOLUTION[pl.cell]));
    expect(h.techniqueName).toMatch(/jednička|kandidát/);
    expect(h.step.explanation.length).toBeGreaterThan(10);
  });

  it('nejdřív upozorní na chybu', () => {
    const v = EASY.split('');
    const empty = v.indexOf('0');
    v[empty] = String((Number(EASY_SOLUTION[empty]) % 9) + 1);
    const h = findHint(p, v.join(''));
    expect(h).toMatchObject({ type: 'mistake', cells: [empty] });
  });

  it('vyřešená mřížka', () => {
    expect(findHint(p, EASY_SOLUTION).type).toBe('solved');
  });

  it('u nevyřešitelné logiky odhalí buňku', () => {
    const sol = gridToString(solve(parseGrid(EASTER_MONSTER))!);
    const monster = puzzleFrom(EASTER_MONSTER, sol);
    const h = findHint(monster, EASTER_MONSTER, 1);
    expect(h).toMatchObject({ type: 'reveal', cell: 1, digit: Number(sol[1]) });
  });

  it('killer: nápověda využívá techniky klecí a je správná', () => {
    const k = generateKiller('medium', { seed: 8, timeBudgetMs: 30_000 })!;
    const h = findHint(k, k.givens);
    expect(h.type).toBe('step');
    if (h.type !== 'step') return;
    const pl = h.step.placements[0];
    expect(pl.digit).toBe(Number(k.solution[pl.cell]));
  });

  it('v postupu nechá jen kroky nutné pro dané číslo', () => {
    const k = generateKiller('medium', { seed: 8, timeBudgetMs: 30_000 })!;
    const values = parseGrid(k.givens);
    for (let n = 0; n < 15; n++) {
      const h = findHint(k, values);
      if (h.type !== 'step') break;
      const final = h.step.placements[0];
      const steps = h.prerequisites.map((x) => x.step);
      const reaches = (list: Step[]) => {
        const s = createLogicState(values, k.cages);
        for (const old of list) {
          const found = TECHNIQUE_BY_ID[old.technique].find(
            s,
            (x) =>
              x.focusCells.join() === old.focusCells.join() &&
              x.eliminations.some((a) => old.eliminations.some((b) => a.cell === b.cell && a.digits & b.digits)),
          );
          if (!found) return false;
          applyStep(s, found);
        }
        return !!TECHNIQUE_BY_ID[h.step.technique].find(s, (x) =>
          x.placements.some((q) => q.cell === final.cell && q.digit === final.digit),
        );
      };
      expect(reaches(steps)).toBe(true);
      steps.forEach((_, i) => expect(reaches(steps.filter((_, j) => j !== i))).toBe(false));
      // Žádný krok nesmí vyloučit správné číslo.
      for (const st of steps)
        for (const e of st.eliminations) expect(e.digits & (1 << (Number(k.solution[e.cell]) - 1))).toBe(0);
      expect(final.digit).toBe(Number(k.solution[final.cell]));
      values[final.cell] = final.digit;
    }
  });
});
