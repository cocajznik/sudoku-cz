import { describe, expect, it } from 'vitest';
import { gridToString, isValidSolution, parseGrid } from '../src/engine/grid';
import { createRng } from '../src/engine/rng';
import { countSolutions, randomSolution, searchSolutions, solve } from '../src/engine/solver';
import type { Cage } from '../src/engine/types';
import { EASTER_MONSTER, EASY, EASY_SOLUTION, SEVENTEEN } from './fixtures';

describe('řešič', () => {
  it('vyřeší snadnou hádanku a výsledek odpovídá známému řešení', () => {
    const sol = solve(parseGrid(EASY));
    expect(sol).not.toBeNull();
    expect(gridToString(sol!)).toBe(EASY_SOLUTION);
  });

  it('vyřeší hádanku se 17 čísly a Easter Monster', () => {
    for (const p of [SEVENTEEN, EASTER_MONSTER]) {
      const g = parseGrid(p);
      const sol = solve(g)!;
      expect(isValidSolution(sol)).toBe(true);
      for (let i = 0; i < 81; i++) if (g[i]) expect(sol[i]).toBe(g[i]);
    }
  });

  it('countSolutions: jednoznačná = 1, prázdná mřížka zastaví na 2, spor = 0', () => {
    expect(countSolutions(parseGrid(SEVENTEEN))).toBe(1);
    expect(countSolutions(parseGrid(EASTER_MONSTER))).toBe(1);
    expect(countSolutions(new Uint8Array(81))).toBe(2);
    const conflict = parseGrid(EASY);
    conflict[2] = 5; // dvě pětky v řádku 1
    expect(countSolutions(conflict)).toBe(0);
  });

  it('pozná nejednoznačnou hádanku po odebrání čísel', () => {
    const g = parseGrid(SEVENTEEN);
    const idx = g.findIndex((v) => v > 0);
    g[idx] = 0;
    expect(countSolutions(g)).toBe(2);
  });

  it('limit počítání řešení se dodrží', () => {
    const r = searchSolutions(new Uint8Array(81), { limit: 5 });
    expect(r.count).toBe(5);
    expect(r.solutions).toHaveLength(5);
  });

  it('maxNodes přeruší hledání', () => {
    const r = searchSolutions(new Uint8Array(81), { limit: 1000, maxNodes: 10 });
    expect(r.aborted).toBe(true);
  });

  it('randomSolution je platná a deterministická podle semínka', () => {
    const a = randomSolution(createRng(7));
    const b = randomSolution(createRng(7));
    const c = randomSolution(createRng(8));
    expect(isValidSolution(a)).toBe(true);
    expect(gridToString(a)).toBe(gridToString(b));
    expect(gridToString(a)).not.toBe(gridToString(c));
  });
});

describe('řešič – killer', () => {
  const sol = parseGrid(EASY_SOLUTION);
  /** Klece jako vodorovné dvojice (+ poslední buňka řádku samostatně). */
  const pairCages: Cage[] = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 8; c += 2) {
      const cells = [r * 9 + c, r * 9 + c + 1];
      pairCages.push({ cells, sum: sol[cells[0]] + sol[cells[1]] });
    }
    pairCages.push({ cells: [r * 9 + 8], sum: sol[r * 9 + 8] });
  }

  it('najde řešení splňující součty klecí', () => {
    const s = solve(new Uint8Array(81), pairCages)!;
    expect(s).not.toBeNull();
    expect(isValidSolution(s, pairCages)).toBe(true);
  });

  it('jednobuňkové klece všude = jednoznačné řešení', () => {
    const cages: Cage[] = [...Array(81).keys()].map((i) => ({ cells: [i], sum: sol[i] }));
    expect(countSolutions(new Uint8Array(81), cages)).toBe(1);
  });

  it('neplatný součet klece = žádné řešení', () => {
    const cages: Cage[] = [{ cells: [0, 1], sum: 2 }]; // 1+1 nelze
    expect(countSolutions(new Uint8Array(81), cages)).toBe(0);
  });

  it('respektuje povolené masky (allowed)', () => {
    const allowed = new Uint16Array(81).fill(0x1ff);
    allowed[0] = 1 << 4; // jen 5
    const s = searchSolutions(new Uint8Array(81), { limit: 1, allowed }).solutions[0];
    expect(s[0]).toBe(5);
  });
});
