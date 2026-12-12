import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameModel } from '../src/game/model';
import { exportBackup, importBackup, parseBackup, BackupError } from '../src/storage/backup';
import { LocalStorageBackend, MemoryKeyValue } from '../src/storage/local';
import { openStorage } from '../src/storage/repo';
import { DEFAULT_SETTINGS, migrateGame, migrateSettings, type CompletedRecord } from '../src/storage/schema';
import type { AppStorage } from '../src/storage/types';
import type { Puzzle } from '../src/engine/types';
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

function makeGame(updatedAt = 1000): GameModel {
  const g = GameModel.create(PUZZLE, updatedAt);
  const empty = EASY.indexOf('0');
  g.toggleNote(empty, 4);
  g.setValue(empty, Number(EASY_SOLUTION[empty]));
  g.elapsedMs = 61_000;
  g.updatedAt = updatedAt;
  return g;
}

const record = (id: string, timeMs: number): CompletedRecord => ({
  id,
  kind: 'classic',
  difficulty: 'easy',
  timeMs,
  mistakes: 0,
  hintsUsed: 0,
  completedAt: 5,
});

/** Stejná sada testů pro IndexedDB i localStorage. */
function suite(name: string, make: () => Promise<AppStorage>) {
  describe(name, () => {
    let s: AppStorage;
    beforeEach(async () => {
      s = await make();
    });

    it('uloží a načte hru včetně poznámek, historie a času', async () => {
      const g = makeGame();
      await s.saveGame(g.toSaved());
      const loaded = await s.getGame(g.id);
      expect(loaded).toEqual(g.toSaved());
      const restored = GameModel.fromSaved(loaded!);
      expect(restored.canUndo).toBe(true);
      restored.undo();
      expect(restored.values[EASY.indexOf('0')]).toBe(0);
      expect(restored.notes[EASY.indexOf('0')]).toBe(1 << 3);
    });

    it('seznam souhrnů je seřazený od nejnovější a obsahuje procento vyplnění', async () => {
      const a = makeGame(1000);
      const b = makeGame(2000);
      await s.saveGame(a.toSaved());
      await s.saveGame(b.toSaved());
      const list = await s.listSummaries();
      expect(list.map((x) => x.id)).toEqual([b.id, a.id]);
      expect(list[0].filledPercent).toBeGreaterThan(0);
      expect(list[0].elapsedMs).toBe(61_000);
    });

    it('přepsání hry aktualizuje souhrn', async () => {
      const g = makeGame();
      await s.saveGame(g.toSaved());
      g.elapsedMs = 99_000;
      await s.saveGame(g.toSaved());
      const list = await s.listSummaries();
      expect(list).toHaveLength(1);
      expect(list[0].elapsedMs).toBe(99_000);
    });

    it('smazání hry odstraní hru i souhrn', async () => {
      const g = makeGame();
      await s.saveGame(g.toSaved());
      await s.deleteGame(g.id);
      expect(await s.getGame(g.id)).toBeUndefined();
      expect(await s.listSummaries()).toEqual([]);
    });

    it('dokončené hry a nastavení', async () => {
      await s.addCompleted(record('a', 100));
      await s.addCompleted(record('b', 200));
      expect((await s.listCompleted()).map((r) => r.id).sort()).toEqual(['a', 'b']);
      expect(await s.getSettings()).toEqual(DEFAULT_SETTINGS);
      await s.saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', errorCheck: 'off' });
      expect((await s.getSettings()).theme).toBe('dark');
    });

    it('clearAll smaže vše', async () => {
      await s.saveGame(makeGame().toSaved());
      await s.addCompleted(record('a', 1));
      await s.clearAll();
      expect(await s.listSummaries()).toEqual([]);
      expect(await s.listCompleted()).toEqual([]);
    });

    it('export → import do prázdného úložiště obnoví data', async () => {
      const g = makeGame();
      await s.saveGame(g.toSaved());
      await s.addCompleted(record('a', 100));
      const backup = JSON.parse(JSON.stringify(await exportBackup(s)));
      await s.clearAll();
      const r = await importBackup(s, backup, 'replace');
      expect(r).toEqual({ games: 1, completed: 1 });
      expect(await s.getGame(g.id)).toEqual(g.toSaved());
    });

    it('import se sloučením ponechá novější verzi hry', async () => {
      const g = makeGame(1000);
      await s.saveGame(g.toSaved());
      const old = await exportBackup(s);
      g.elapsedMs = 500_000;
      g.updatedAt = 9999;
      await s.saveGame(g.toSaved());
      const r = await importBackup(s, old, 'merge');
      expect(r.games).toBe(0);
      expect((await s.getGame(g.id))!.elapsedMs).toBe(500_000);
    });
  });
}

suite('IndexedDB', () => openStorage({ indexedDB: new IDBFactory(), localStorage: null }));
suite('localStorage (fallback)', async () => new LocalStorageBackend(new MemoryKeyValue()));

describe('výběr úložiště a validace', () => {
  it('bez IndexedDB použije localStorage, bez obojího paměť', async () => {
    const ls = new MemoryKeyValue() as unknown as Storage;
    expect((await openStorage({ indexedDB: null, localStorage: ls })).backend).toBe('localstorage');
    expect((await openStorage({ indexedDB: null, localStorage: null })).backend).toBe('memory');
  });

  it('neplatná záloha vyhodí srozumitelnou chybu', () => {
    expect(() => parseBackup(null)).toThrow(BackupError);
    expect(() => parseBackup({ app: 'jiná' })).toThrow('není záloha');
    expect(() => parseBackup({ app: 'sudoku-cz', format: 9 })).toThrow('verze');
  });

  it('migrateGame odmítne poškozená data a doplní chybějící pole', () => {
    expect(migrateGame({ id: 'x' })).toBeNull();
    const g = migrateGame({ id: 'x', puzzle: PUZZLE, values: EASY });
    expect(g?.notes).toHaveLength(81);
    expect(g?.historyIndex).toBe(0);
  });

  it('migrateSettings opraví neznámé hodnoty', () => {
    expect(migrateSettings({ errorCheck: 'nesmysl', theme: 'dark' })).toMatchObject({
      errorCheck: 'immediate',
      theme: 'dark',
    });
  });

  it('migrateSettings: zvýraznění klece převezme starý společný přepínač', () => {
    expect(migrateSettings({ highlightPeers: false })).toMatchObject({ highlightPeers: false, highlightCage: false });
    expect(migrateSettings({ highlightPeers: true })).toMatchObject({ highlightCage: true });
    expect(migrateSettings({ highlightPeers: false, highlightCage: true })).toMatchObject({ highlightCage: true });
    expect(migrateSettings({})).toMatchObject({ highlightPeers: true, highlightCage: true });
  });
});
