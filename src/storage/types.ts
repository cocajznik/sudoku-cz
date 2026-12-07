import type { CompletedRecord, GameSummary, SavedGame, Settings } from './schema';

export type BackendKind = 'indexeddb' | 'localstorage' | 'memory';

/** Společné rozhraní úložiště (IndexedDB / localStorage / paměť). */
export interface AppStorage {
  readonly backend: BackendKind;
  /** Rozehrané hry, nejnovější první. */
  listSummaries(): Promise<GameSummary[]>;
  getGame(id: string): Promise<SavedGame | undefined>;
  /** Uloží hru i její souhrn najednou. */
  saveGame(game: SavedGame): Promise<void>;
  deleteGame(id: string): Promise<void>;
  listGames(): Promise<SavedGame[]>;
  listCompleted(): Promise<CompletedRecord[]>;
  addCompleted(record: CompletedRecord): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  clearAll(): Promise<void>;
}
