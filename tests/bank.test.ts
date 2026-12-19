import { describe, expect, it } from 'vitest';
import { fromBankEntry, pickFromBank, type PuzzleBank } from '../src/engine/bank';
import { isValidSolution, parseGrid } from '../src/engine/grid';
import { KILLER_PROFILES } from '../src/engine/killerGenerator';
import { fitsDifficulty, logicSolve } from '../src/engine/rating';
import { createRng } from '../src/engine/rng';
import { countSolutions } from '../src/engine/solver';
import type { Difficulty, GameKind } from '../src/engine/types';
import bankJson from '../src/data/bank.json';

const bank = bankJson as PuzzleBank;

describe('předgenerovaná banka', () => {
  const entries = Object.entries(bank).flatMap(([kind, byDiff]) =>
    Object.entries(byDiff ?? {}).map(([d, list]) => [kind as GameKind, d as Difficulty, list!] as const),
  );

  it('obsahuje nejtěžší úrovně obou typů', () => {
    expect(bank.classic?.diabolic?.length).toBeGreaterThan(10);
    expect(bank.killer?.expert?.length).toBeGreaterThan(10);
  });

  for (const [kind, d, list] of entries) {
    it(`${kind}/${d}: hádanky jsou platné, jednoznačné a správné obtížnosti`, () => {
      for (const e of list.slice(0, 8)) {
        const p = fromBankEntry(e, kind, d);
        expect(isValidSolution(parseGrid(p.solution), p.cages)).toBe(true);
        expect(countSolutions(parseGrid(p.givens), p.cages)).toBe(1);
        expect(fitsDifficulty(kind, d, p.rating)).toBe(true);
        if (kind === 'killer')
          expect(logicSolve(parseGrid(p.givens), p.cages).longestRun).toBeLessThanOrEqual(KILLER_PROFILES[d].maxRun);
      }
    });
  }

  it('výběr z banky vrací pokaždé jinak vypadající hádanku', () => {
    const rng = createRng(1);
    const ids = new Set<string>();
    for (let k = 0; k < 20; k++) ids.add(pickFromBank(bank, 'killer', 'expert', rng)!.id);
    expect(ids.size).toBeGreaterThan(15);
  });
});
