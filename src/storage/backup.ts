import {
  migrateCompleted,
  migrateGame,
  migrateSettings,
  type BackupFile,
  type CompletedRecord,
  type SavedGame,
} from './schema';
import type { AppStorage } from './types';

export async function exportBackup(storage: AppStorage, now = new Date()): Promise<BackupFile> {
  return {
    app: 'sudoku-cz',
    format: 1,
    exportedAt: now.toISOString(),
    settings: await storage.getSettings(),
    games: await storage.listGames(),
    completed: await storage.listCompleted(),
  };
}

export function backupFileName(now = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `sudoku-zaloha-${d}.json`;
}

export interface ImportResult {
  games: number;
  completed: number;
}

export class BackupError extends Error {}

/** Ověří strukturu zálohy; vyhodí BackupError s českou zprávou. */
export function parseBackup(data: unknown): {
  games: SavedGame[];
  completed: CompletedRecord[];
  settings: ReturnType<typeof migrateSettings>;
} {
  if (!data || typeof data !== 'object') throw new BackupError('Soubor neobsahuje platnou zálohu.');
  const b = data as Partial<BackupFile>;
  if (b.app !== 'sudoku-cz') throw new BackupError('Soubor není záloha této aplikace.');
  if (b.format !== 1) throw new BackupError('Nepodporovaná verze zálohy.');
  if (!Array.isArray(b.games) || !Array.isArray(b.completed)) throw new BackupError('Záloha je poškozená.');
  return {
    games: b.games.map(migrateGame).filter((g): g is SavedGame => !!g),
    completed: b.completed.map(migrateCompleted).filter((r): r is CompletedRecord => !!r),
    settings: migrateSettings(b.settings),
  };
}

/**
 * Obnoví data ze zálohy. Režim „merge“ ponechá stávající data a u stejných her
 * zachová novější verzi; „replace“ nejdřív vše smaže.
 */
export async function importBackup(
  storage: AppStorage,
  data: unknown,
  mode: 'merge' | 'replace' = 'merge',
): Promise<ImportResult> {
  const parsed = parseBackup(data);
  if (mode === 'replace') {
    await storage.clearAll();
    await storage.saveSettings(parsed.settings);
  }
  let games = 0;
  for (const g of parsed.games) {
    const existing = mode === 'merge' ? await storage.getGame(g.id) : undefined;
    if (existing && existing.updatedAt >= g.updatedAt) continue;
    await storage.saveGame(g);
    games++;
  }
  const known = new Set((await storage.listCompleted()).map((r) => r.id));
  let completed = 0;
  for (const r of parsed.completed) {
    if (known.has(r.id)) continue;
    await storage.addCompleted(r);
    completed++;
  }
  return { games, completed };
}
