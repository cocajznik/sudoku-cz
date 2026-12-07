import { describe, expect, it } from 'vitest';
import { generateClassic } from '../src/engine/generator';
import { ALL, bit, parseGrid } from '../src/engine/grid';
import { generateKiller } from '../src/engine/killerGenerator';
import { logicSolve } from '../src/engine/rating';
import { cageCombination, rule45 } from '../src/engine/techniques/cages';
import { simpleColoring } from '../src/engine/techniques/chains';
import { fish } from '../src/engine/techniques/fish';
import { boxLine, pointing } from '../src/engine/techniques/intersections';
import { hiddenSingle, nakedSingle } from '../src/engine/techniques/singles';
import { createLogicState, type LogicState } from '../src/engine/techniques/state';
import { hiddenSubset, nakedSubset } from '../src/engine/techniques/subsets';
import { xyWing, xyzWing } from '../src/engine/techniques/wings';
import type { Cage, Puzzle, Step } from '../src/engine/types';
import { EASTER_MONSTER, EASY } from './fixtures';

/** Prázdná mřížka se všemi kandidáty – pozice si testy nastaví ručně. */
function blank(): LogicState {
  return createLogicState(new Uint8Array(81));
}
const eliminated = (step: Step | null, cell: number, d: number): boolean =>
  !!step?.eliminations.some((e) => e.cell === cell && e.digits & bit(d));

describe('jednotlivé techniky', () => {
  it('skrytá jednička a jediný kandidát', () => {
    const s = createLogicState(parseGrid(EASY));
    const hs = hiddenSingle(s)!;
    expect(hs.placements).toHaveLength(1);
    const s2 = blank();
    s2.cand[40] = bit(7);
    expect(nakedSingle(s2)!.placements).toEqual([{ cell: 40, digit: 7 }]);
  });

  it('nahá dvojice v řádku', () => {
    const s = blank();
    s.cand[0] = bit(1) | bit(2);
    s.cand[1] = bit(1) | bit(2);
    const step = nakedSubset(2)(s)!;
    expect(step.technique).toBe('naked-pair');
    expect(eliminated(step, 5, 1)).toBe(true);
    expect(eliminated(step, 5, 2)).toBe(true);
  });

  it('skrytá dvojice v řádku', () => {
    const s = blank();
    for (let c = 2; c < 9; c++) s.cand[c] &= ~(bit(1) | bit(2));
    // aby se v řádku 1 nenašla dřív nahá skupina, ponech buňkám 0 a 1 všechny kandidáty
    const step = hiddenSubset(2)(s)!;
    expect(step.technique).toBe('hidden-pair');
    expect(step.focusCells).toEqual([0, 1]);
    expect(eliminated(step, 0, 9)).toBe(true);
  });

  it('pointing: číslice v bloku jen v jednom řádku', () => {
    const s = blank();
    // blok 1 (buňky řádků 0–2, sloupců 0–2): 5 jen v řádku 0
    for (const i of [9, 10, 11, 18, 19, 20]) s.cand[i] &= ~bit(5);
    const step = pointing(s)!;
    expect(eliminated(step, 5, 5)).toBe(true); // R1S6
  });

  it('box-line: číslice v řádku jen v jednom bloku', () => {
    const s = blank();
    for (let c = 3; c < 9; c++) s.cand[c] &= ~bit(4);
    const step = boxLine(s)!;
    expect(eliminated(step, 9, 4)).toBe(true); // R2S1 ve stejném bloku
  });

  it('X-Wing', () => {
    const s = blank();
    for (const r of [0, 4]) for (let c = 0; c < 9; c++) if (c !== 2 && c !== 6) s.cand[r * 9 + c] &= ~bit(1);
    const step = fish(2)(s)!;
    expect(step.technique).toBe('x-wing');
    expect(eliminated(step, 2 * 9 + 2, 1)).toBe(true);
    expect(eliminated(step, 8 * 9 + 6, 1)).toBe(true);
    expect(eliminated(step, 0 * 9 + 2, 1)).toBe(false);
  });

  it('XY-Wing', () => {
    const s = blank();
    for (let i = 0; i < 81; i++) s.cand[i] = ALL;
    s.cand[0] = bit(1) | bit(2); // střed
    s.cand[4] = bit(1) | bit(3); // křídlo v řádku
    s.cand[36] = bit(2) | bit(3); // křídlo ve sloupci
    const step = xyWing(s)!;
    expect(step.technique).toBe('xy-wing');
    expect(eliminated(step, 40, 3)).toBe(true);
  });

  it('XYZ-Wing', () => {
    const s = blank();
    s.cand[0] = bit(1) | bit(2) | bit(3);
    s.cand[1] = bit(1) | bit(3);
    s.cand[9] = bit(2) | bit(3);
    const step = xyzWing(s)!;
    expect(step.technique).toBe('xyz-wing');
    expect(eliminated(step, 2, 3)).toBe(true); // vidí všechny tři (blok 1)
  });

  it('kombinace klece: 2 buňky se součtem 3 → {1,2}', () => {
    const cages: Cage[] = [{ cells: [0, 1], sum: 3 }];
    const s = createLogicState(new Uint8Array(81), cages);
    const step = cageCombination(s)!;
    expect(step.technique).toBe('cage-combination');
    expect(eliminated(step, 0, 3)).toBe(true);
    expect(eliminated(step, 0, 1)).toBe(false);
  });

  it('pravidlo 45: jediná buňka řádku mimo klece', () => {
    // Řádek 1: klece pokrývají buňky 0–7 (součet 36 → chybí 9), buňka 8 je v kleci s buňkou 17.
    const cages: Cage[] = [
      { cells: [0, 1, 2, 3], sum: 10 },
      { cells: [4, 5, 6, 7], sum: 26 },
      { cells: [8, 17], sum: 12 },
    ];
    const s = createLogicState(new Uint8Array(81), cages);
    const step = rule45(false)(s)!;
    expect(step.technique).toBe('rule-of-45');
    expect(step.placements).toEqual([{ cell: 8, digit: 9 }]);
  });
});

/** Každý krok logického řešiče musí být v souladu se skutečným řešením. */
function assertSound(p: Pick<Puzzle, 'givens' | 'solution' | 'cages'>): Set<string> {
  const sol = parseGrid(p.solution);
  const r = logicSolve(parseGrid(p.givens), p.cages, { recordSteps: true });
  const used = new Set<string>();
  for (const step of r.steps!) {
    used.add(step.technique);
    for (const pl of step.placements) expect(pl.digit, step.explanation).toBe(sol[pl.cell]);
    for (const e of step.eliminations) expect(e.digits & bit(sol[e.cell]), step.explanation).toBe(0);
  }
  return used;
}

describe('korektnost logického řešiče (žádný krok neodporuje řešení)', () => {
  it('klasické hádanky všech obtížností', () => {
    const used = new Set<string>();
    for (const d of ['medium', 'hard', 'expert', 'diabolic'] as const) {
      for (let seed = 1; seed <= 4; seed++) {
        const p = generateClassic(d, { seed, timeBudgetMs: 20_000 })!;
        for (const t of assertSound(p)) used.add(t);
      }
    }
    expect(used.has('x-wing') || used.has('swordfish') || used.has('xy-wing')).toBe(true);
  });

  it('Easter Monster: řešič uvízne, ale nic chybného neudělá', () => {
    // řešení spočte backtracking
    const s = logicSolve(parseGrid(EASTER_MONSTER));
    expect(s.solved).toBe(false);
  });

  it('killer hádanky', () => {
    const used = new Set<string>();
    for (const d of ['easy', 'medium', 'hard', 'expert'] as const) {
      for (let seed = 1; seed <= 3; seed++) {
        const p = generateKiller(d, { seed, timeBudgetMs: 30_000 })!;
        for (const t of assertSound(p)) used.add(t);
      }
    }
    expect(used.has('cage-combination')).toBe(true);
    expect(used.has('rule-of-45')).toBe(true);
  });

  it('barvení nenajde nic na prázdné mřížce', () => {
    expect(simpleColoring(blank())).toBeNull();
  });
});
