import { describe, expect, it } from 'vitest';
import { pickFromBank, toBankEntry, type PuzzleBank } from '../src/engine/bank';
import { generateClassic } from '../src/engine/generator';
import { isConnected, isValidSolution, parseGrid } from '../src/engine/grid';
import { generatePuzzle } from '../src/engine/index';
import { generateKiller, KILLER_PROFILES } from '../src/engine/killerGenerator';
import { fitsDifficulty, logicSolve, ratePuzzle } from '../src/engine/rating';
import { createRng } from '../src/engine/rng';
import { countSolutions } from '../src/engine/solver';
import { transformClassic, transformKiller } from '../src/engine/transform';
import { CLASSIC_DIFFICULTIES, KILLER_DIFFICULTIES, type Puzzle } from '../src/engine/types';

function checkBasics(p: Puzzle): void {
  const g = parseGrid(p.givens);
  const s = parseGrid(p.solution);
  expect(isValidSolution(s, p.cages)).toBe(true);
  for (let i = 0; i < 81; i++) if (g[i]) expect(g[i]).toBe(s[i]);
  expect(countSolutions(g, p.cages, 2)).toBe(1);
}

function checkCages(p: Puzzle): void {
  const s = parseGrid(p.solution);
  const seen = new Uint8Array(81);
  for (const cage of p.cages!) {
    expect(isConnected(cage.cells)).toBe(true);
    const digits = cage.cells.map((c) => s[c]);
    expect(new Set(digits).size).toBe(digits.length);
    expect(digits.reduce((a, b) => a + b, 0)).toBe(cage.sum);
    for (const c of cage.cells) seen[c]++;
  }
  expect([...seen].every((x) => x === 1)).toBe(true);
}

describe('generátor klasického sudoku', () => {
  for (const d of CLASSIC_DIFFICULTIES) {
    it(`${d}: platná, jednoznačná hádanka cílové obtížnosti`, () => {
      for (let seed = 11; seed <= 13; seed++) {
        const p = generateClassic(d, { seed, timeBudgetMs: 20_000 })!;
        expect(p).not.toBeNull();
        checkBasics(p);
        expect(fitsDifficulty('classic', d, p.rating)).toBe(true);
        expect(ratePuzzle(parseGrid(p.givens))).toEqual(p.rating);
      }
    });
  }

  it('snadná má víc zadaných čísel než expert', () => {
    const count = (p: Puzzle): number => p.givens.replace(/0/g, '').length;
    const easy = generateClassic('easy', { seed: 5 })!;
    const expert = generateClassic('expert', { seed: 5, timeBudgetMs: 20_000 })!;
    expect(count(easy)).toBeGreaterThan(count(expert));
  });

  it('stejné semínko = stejná hádanka', () => {
    const a = generateClassic('medium', { seed: 99, timeBudgetMs: 20_000 })!;
    const b = generateClassic('medium', { seed: 99, timeBudgetMs: 20_000 })!;
    expect(a.givens).toBe(b.givens);
  });
});

describe('generátor killer sudoku', () => {
  for (const d of KILLER_DIFFICULTIES) {
    it(`${d}: souvislé klece, správné součty, jednoznačnost, obtížnost`, () => {
      for (let seed = 21; seed <= 23; seed++) {
        const p = generateKiller(d, { seed, timeBudgetMs: 30_000 })!;
        expect(p).not.toBeNull();
        checkCages(p);
        checkBasics(p);
        expect(fitsDifficulty('killer', d, p.rating)).toBe(true);
        const givens = p.givens.replace(/0/g, '').length;
        expect(givens).toBeLessThanOrEqual(KILLER_PROFILES[d].maxGivens);
        expect(logicSolve(parseGrid(p.givens), p.cages).longestRun).toBeLessThanOrEqual(KILLER_PROFILES[d].maxRun);
        const maxCage = Math.max(...p.cages!.map((c) => c.cells.length));
        expect(maxCage).toBeLessThanOrEqual(KILLER_PROFILES[d].maxSize + 1);
      }
    });
  }

  it('s obtížností ubývá zadaných čísel', () => {
    const avg = KILLER_DIFFICULTIES.map((d) => {
      let n = 0;
      for (let seed = 31; seed <= 36; seed++)
        n += generateKiller(d, { seed, timeBudgetMs: 30_000 })!.givens.replace(/0/g, '').length;
      return n / 6;
    });
    for (let i = 1; i < avg.length; i++) expect(avg[i]).toBeLessThan(avg[i - 1]);
  });
});

describe('transformace a banka', () => {
  it('transformace klasické hádanky zachová jednoznačnost', () => {
    const p = generateClassic('hard', { seed: 4, timeBudgetMs: 20_000 })!;
    const rng = createRng(1);
    for (let k = 0; k < 5; k++) {
      const t = transformClassic(p, rng);
      checkBasics(t);
      expect(t.givens.replace(/0/g, '').length).toBe(p.givens.replace(/0/g, '').length);
      expect(ratePuzzle(parseGrid(t.givens)).maxTier).toBe(p.rating.maxTier);
    }
  });

  it('transformace killeru zachová klece i jednoznačnost', () => {
    const p = generateKiller('medium', { seed: 4, timeBudgetMs: 30_000 })!;
    const rng = createRng(2);
    for (let k = 0; k < 6; k++) {
      const t = transformKiller(p, rng);
      checkCages(t);
      checkBasics(t);
    }
  });

  it('záloha z banky, když generátor nestihne limit', () => {
    const p = generateClassic('diabolic', { seed: 1, timeBudgetMs: 20_000 })!;
    const bank: PuzzleBank = { classic: { diabolic: [toBankEntry(p)] } };
    const fromBank = pickFromBank(bank, 'classic', 'diabolic', createRng(3))!;
    expect(fromBank.source).toBe('bank');
    checkBasics(fromBank);
    // generátor s nulovým rozpočtem: první pokus doběhne, nemusí trefit obtížnost → banka
    const g = generatePuzzle('classic', 'diabolic', { seed: 5, timeBudgetMs: 0, bank });
    expect(g).not.toBeNull();
  });
});
