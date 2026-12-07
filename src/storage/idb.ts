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
import type { AppStorage } from './types';

const DB_NAME = 'sudoku-cz';
const DB_VERSION = 1;
const STORES = ['games', 'summaries', 'completed', 'meta'] as const;
type StoreName = (typeof STORES)[number];

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export function openDb(factory: IDBFactory = indexedDB, timeoutMs = 3000): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Safari občas na otevření DB nikdy neodpoví → timeout a fallback.
    const timer = setTimeout(() => reject(new Error('IndexedDB timeout')), timeoutMs);
    let open: IDBOpenDBRequest;
    try {
      open = factory.open(DB_NAME, DB_VERSION);
    } catch (e) {
      clearTimeout(timer);
      reject(e);
      return;
    }
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('summaries')) {
        const s = db.createObjectStore('summaries', { keyPath: 'id' });
        s.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains('completed')) db.createObjectStore('completed', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    open.onsuccess = () => {
      clearTimeout(timer);
      resolve(open.result);
    };
    open.onerror = () => {
      clearTimeout(timer);
      reject(open.error);
    };
    open.onblocked = () => {
      clearTimeout(timer);
      reject(new Error('IndexedDB blocked'));
    };
  });
}

export class IdbStorage implements AppStorage {
  readonly backend = 'indexeddb' as const;
  constructor(private db: IDBDatabase) {}

  private async run<T>(
    stores: StoreName[],
    mode: IDBTransactionMode,
    fn: (t: IDBTransaction) => Promise<T> | T,
  ): Promise<T> {
    const t = this.db.transaction(stores, mode);
    const done = new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error ?? new Error('Transakce přerušena'));
    });
    const result = await fn(t);
    await done;
    return result;
  }

  async listSummaries(): Promise<GameSummary[]> {
    const all = await this.run(['summaries'], 'readonly', (t) => req(t.objectStore('summaries').getAll()));
    return (all as GameSummary[]).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async getGame(id: string): Promise<SavedGame | undefined> {
    const raw = await this.run(['games'], 'readonly', (t) => req(t.objectStore('games').get(id)));
    return migrateGame(raw) ?? undefined;
  }

  async listGames(): Promise<SavedGame[]> {
    const all = await this.run(['games'], 'readonly', (t) => req(t.objectStore('games').getAll()));
    return (all as unknown[]).map(migrateGame).filter((g): g is SavedGame => !!g);
  }

  async saveGame(game: SavedGame): Promise<void> {
    await this.run(['games', 'summaries'], 'readwrite', (t) => {
      t.objectStore('games').put(game);
      t.objectStore('summaries').put(summarize(game));
    });
  }

  async deleteGame(id: string): Promise<void> {
    await this.run(['games', 'summaries'], 'readwrite', (t) => {
      t.objectStore('games').delete(id);
      t.objectStore('summaries').delete(id);
    });
  }

  async listCompleted(): Promise<CompletedRecord[]> {
    const all = await this.run(['completed'], 'readonly', (t) => req(t.objectStore('completed').getAll()));
    return (all as unknown[]).map(migrateCompleted).filter((r): r is CompletedRecord => !!r);
  }

  async addCompleted(record: CompletedRecord): Promise<void> {
    await this.run(['completed'], 'readwrite', (t) => {
      t.objectStore('completed').put(record);
    });
  }

  async getSettings(): Promise<Settings> {
    const raw = (await this.run(['meta'], 'readonly', (t) => req(t.objectStore('meta').get('settings')))) as
      | { value: unknown }
      | undefined;
    return migrateSettings(raw?.value);
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.run(['meta'], 'readwrite', (t) => {
      t.objectStore('meta').put({ key: 'settings', value: settings });
    });
  }

  async clearAll(): Promise<void> {
    await this.run([...STORES], 'readwrite', (t) => {
      for (const s of STORES) t.objectStore(s).clear();
    });
  }
}
