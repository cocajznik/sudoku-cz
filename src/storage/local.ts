import {
  migrateCompleted,
  migrateGame,
  migrateSettings,
  summarize,
  type CompletedRecord,
  type GameSummary,
  type SavedGame,
  type Settings,
} from './schema';
import type { AppStorage, BackendKind } from './types';

const P = 'sudoku-cz:';
const K_SUMMARIES = P + 'summaries';
const K_COMPLETED = P + 'completed';
const K_SETTINGS = P + 'settings';
const gameKey = (id: string): string => P + 'game:' + id;

/** Minimální podmnožina rozhraní Storage (umožní paměťovou náhradu v testech/soukromém režimu). */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export class MemoryKeyValue implements KeyValue {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

/** Fallback úložiště nad localStorage (nebo pamětí). */
export class LocalStorageBackend implements AppStorage {
  constructor(
    private kv: KeyValue,
    readonly backend: BackendKind = 'localstorage',
  ) {}

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = this.kv.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
  private write(key: string, value: unknown): void {
    this.kv.setItem(key, JSON.stringify(value));
  }

  async listSummaries(): Promise<GameSummary[]> {
    return this.read<GameSummary[]>(K_SUMMARIES, []).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async getGame(id: string): Promise<SavedGame | undefined> {
    return migrateGame(this.read<unknown>(gameKey(id), null)) ?? undefined;
  }

  async listGames(): Promise<SavedGame[]> {
    const ids = this.read<GameSummary[]>(K_SUMMARIES, []).map((s) => s.id);
    const out: SavedGame[] = [];
    for (const id of ids) {
      const g = await this.getGame(id);
      if (g) out.push(g);
    }
    return out;
  }

  async saveGame(game: SavedGame): Promise<void> {
    this.write(gameKey(game.id), game);
    const list = this.read<GameSummary[]>(K_SUMMARIES, []).filter((s) => s.id !== game.id);
    list.push(summarize(game));
    this.write(K_SUMMARIES, list);
  }

  async deleteGame(id: string): Promise<void> {
    this.kv.removeItem(gameKey(id));
    this.write(
      K_SUMMARIES,
      this.read<GameSummary[]>(K_SUMMARIES, []).filter((s) => s.id !== id),
    );
  }

  async listCompleted(): Promise<CompletedRecord[]> {
    return this.read<unknown[]>(K_COMPLETED, [])
      .map(migrateCompleted)
      .filter((r): r is CompletedRecord => !!r);
  }

  async addCompleted(record: CompletedRecord): Promise<void> {
    const list = (await this.listCompleted()).filter((r) => r.id !== record.id);
    list.push(record);
    this.write(K_COMPLETED, list);
  }

  async getSettings(): Promise<Settings> {
    return migrateSettings(this.read<unknown>(K_SETTINGS, null));
  }

  async saveSettings(settings: Settings): Promise<void> {
    this.write(K_SETTINGS, settings);
  }

  async clearAll(): Promise<void> {
    const keys: string[] = [];
    for (let i = 0; i < this.kv.length; i++) {
      const k = this.kv.key(i);
      if (k?.startsWith(P)) keys.push(k);
    }
    for (const k of keys) this.kv.removeItem(k);
  }
}
