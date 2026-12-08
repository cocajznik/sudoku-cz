import { describe, expect, it } from 'vitest';
import { bit } from '../src/engine/grid';
import type { Puzzle } from '../src/engine/types';
import { GameModel } from '../src/game/model';
import { computeStats, statKey } from '../src/game/stats';
import { EASY, EASY_SOLUTION } from './fixtures';

const PUZZLE: Puzzle = {
  id: 'p1',
  kind: 'classic',
  difficulty: 'easy',
  givens: EASY,
  solution: EASY_SOLUTION,
  rating: { maxTier: 1, hardest: 'hidden-single', score: 40 },
  source: 'generated',
};
const SOL = (i: number) => Number(EASY_SOLUTION[i]);
// R1S3 (index 2) je prázdná, správně 4; R1S4 (index 3) prázdná, správně 6
const A = 2;
const B = 3;

describe('herní model', () => {
  it('zadaná čísla nelze měnit', () => {
    const g = GameModel.create(PUZZLE);
    expect(g.setValue(0, 1)).toBeNull();
    expect(g.erase(0)).toBeNull();
  });

  it('vložení čísla, chyby a undo/redo', () => {
    const g = GameModel.create(PUZZLE);
    const r = g.setValue(A, 9)!;
    expect(r.wrong).toBe(true);
    expect(g.mistakes).toBe(1);
    expect(g.wrongCells()).toEqual([A]);
    g.setValue(A, SOL(A));
    expect(g.values[A]).toBe(SOL(A));
    g.undo();
    expect(g.values[A]).toBe(9);
    g.undo();
    expect(g.values[A]).toBe(0);
    expect(g.canUndo).toBe(false);
    g.redo();
    g.redo();
    expect(g.values[A]).toBe(SOL(A));
    expect(g.canRedo).toBe(false);
    // chyby se undo neodečítají
    expect(g.mistakes).toBe(1);
  });

  it('nový tah po undo zahodí redo větev', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, 1);
    g.undo();
    g.setValue(A, 2);
    expect(g.canRedo).toBe(false);
    expect(g.history).toHaveLength(1);
  });

  it('stejná číslice podruhé buňku vymaže', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, SOL(A));
    g.setValue(A, SOL(A));
    expect(g.values[A]).toBe(0);
  });

  it('poznámky a jejich automatické odstranění (jedním tahem)', () => {
    const g = GameModel.create(PUZZLE);
    g.toggleNote(B, 4);
    g.toggleNote(B, 6);
    expect(g.notes[B]).toBe(bit(4) | bit(6));
    g.setValue(A, 4, { autoRemoveNotes: true });
    expect(g.notes[B]).toBe(bit(6));
    g.undo();
    expect(g.notes[B]).toBe(bit(4) | bit(6));
    // bez automatického mazání zůstanou
    g.setValue(A, 4, { autoRemoveNotes: false });
    expect(g.notes[B]).toBe(bit(4) | bit(6));
  });

  it('poznámku nelze dát do vyplněné buňky; guma smaže hodnotu i poznámky', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, 4);
    expect(g.toggleNote(A, 1)).toBeNull();
    g.erase(A);
    expect(g.values[A]).toBe(0);
  });

  it('automatické poznámky odpovídají kandidátům', () => {
    const g = GameModel.create(PUZZLE);
    g.fillAllNotes();
    expect(g.notes[A] & bit(SOL(A))).toBeTruthy();
    expect(g.notes[A] & bit(5)).toBe(0); // 5 je v řádku 1
    expect(g.notes[0]).toBe(0); // zadaná buňka
    g.undo();
    expect(g.notes[A]).toBe(0);
  });

  it('tlačítko Kandidáti zapíná a vypíná automatické poznámky', () => {
    const g = GameModel.create(PUZZLE);
    g.toggleNote(B, 1); // vlastní poznámka hráče
    expect(g.autoNotesShown).toBe(false);

    // Zapnout a hned vypnout → vlastní poznámky zůstanou, jako by se nic nestalo.
    expect(g.toggleAllNotes()).toBe('shown');
    expect(g.autoNotesShown).toBe(true);
    expect(g.notes[A] & bit(SOL(A))).toBeTruthy();
    expect(g.toggleAllNotes()).toBe('hidden');
    expect(g.autoNotesShown).toBe(false);
    expect(g.notes[A]).toBe(0);
    expect(g.notes[B]).toBe(bit(1));
    expect(g.canRedo).toBe(true);

    // Zapnout, zahrát tah, vypnout → smažou se všechny poznámky, jde to vrátit.
    g.toggleAllNotes();
    g.setValue(A, SOL(A));
    expect(g.autoNotesShown).toBe(true);
    expect(g.toggleAllNotes()).toBe('hidden');
    expect(g.notes.every((n) => n === 0)).toBe(true);
    expect(g.values[A]).toBe(SOL(A));
    g.undo();
    expect(g.autoNotesShown).toBe(true);
    expect(g.notes[B]).not.toBe(0);
  });

  it('konflikty v řádku', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, 5); // R1S1 je zadaná 5
    expect([...g.conflicts()].sort((a, b) => a - b)).toEqual([0, A]);
  });

  it('nápověda (odhalení) se počítá a dokončení hry', () => {
    const g = GameModel.create(PUZZLE);
    g.reveal(A);
    expect(g.values[A]).toBe(SOL(A));
    expect(g.hintsUsed).toBe(1);
    let last;
    for (let i = 0; i < 81; i++) if (!g.values[i]) last = g.setValue(i, SOL(i));
    expect(last!.completed).toBe(true);
    expect(g.status).toBe('completed');
    expect(g.isSolved()).toBe(true);
    expect(g.canUndo).toBe(false);
    expect(g.filledPercent()).toBe(100);
  });

  it('smazání chybných čísel jedním tahem', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, 9);
    g.setValue(B, 6);
    g.eraseWrong();
    expect(g.values[A]).toBe(0);
    expect(g.values[B]).toBe(6);
  });

  it('zbývající výskyty číslic', () => {
    const g = GameModel.create(PUZZLE);
    const count5 = [...EASY].filter((c) => c === '5').length;
    expect(g.remaining(5)).toBe(9 - count5);
  });

  it('serializace zachová celý stav', () => {
    const g = GameModel.create(PUZZLE);
    g.setValue(A, 4);
    g.toggleNote(B, 2);
    g.undo();
    const back = GameModel.fromSaved(JSON.parse(JSON.stringify(g.toSaved())));
    expect(back.toSaved()).toEqual(g.toSaved());
    expect(back.canRedo).toBe(true);
  });

  it('killer: konflikt při překročení součtu klece', () => {
    const killer: Puzzle = { ...PUZZLE, kind: 'killer', givens: '0'.repeat(81), cages: [{ cells: [0, 1], sum: 8 }] };
    const g = GameModel.create(killer);
    g.setValue(0, 5);
    g.setValue(1, 7);
    expect(g.conflicts().has(1)).toBe(true);
    // poznámky se mažou i v kleci
    const k2 = GameModel.create({ ...killer, cages: [{ cells: [0, 80], sum: 10 }] });
    k2.toggleNote(80, 3);
    k2.setValue(0, 3);
    expect(k2.notes[80]).toBe(0);
  });
});

describe('statistiky', () => {
  it('nejlepší a průměrný čas podle typu a obtížnosti', () => {
    const base = { kind: 'classic' as const, difficulty: 'easy' as const, mistakes: 0, hintsUsed: 0, completedAt: 1 };
    const s = computeStats([
      { ...base, id: 'a', timeMs: 100_000 },
      { ...base, id: 'b', timeMs: 60_000, hintsUsed: 2 },
      { ...base, id: 'c', timeMs: 80_000, difficulty: 'hard' },
    ]);
    const easy = s[statKey('classic', 'easy')];
    expect(easy).toEqual({ count: 2, bestMs: 60_000, avgMs: 80_000, bestCleanMs: 100_000 });
    expect(s[statKey('classic', 'hard')].count).toBe(1);
  });
});
