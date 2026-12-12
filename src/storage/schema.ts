import type { Cage, Difficulty, GameKind, GridString, Puzzle } from '../engine/types';

export const SCHEMA = 1;

/** Jedna změna buňky; tah může změnit víc buněk (auto-odstranění poznámek). */
export interface CellChange {
  cell: number;
  v0: number;
  v1: number;
  n0: number;
  n1: number;
}

export type MoveKind = 'value' | 'note' | 'erase' | 'hint' | 'autonotes' | 'clearnotes';

export interface Move {
  kind: MoveKind;
  changes: CellChange[];
}

export interface SavedGame {
  schema: 1;
  id: string;
  puzzle: Puzzle;
  values: GridString;
  notes: number[];
  history: Move[];
  historyIndex: number;
  elapsedMs: number;
  mistakes: number;
  hintsUsed: number;
  status: 'playing' | 'completed';
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

/** Odvozený záznam pro seznam „Moje hry“ (načte se bez historie tahů). */
export interface GameSummary {
  id: string;
  kind: GameKind;
  difficulty: Difficulty;
  givens: GridString;
  values: GridString;
  cages?: Cage[];
  filledPercent: number;
  elapsedMs: number;
  mistakes: number;
  createdAt: number;
  updatedAt: number;
}

export interface CompletedRecord {
  id: string;
  kind: GameKind;
  difficulty: Difficulty;
  timeMs: number;
  mistakes: number;
  hintsUsed: number;
  completedAt: number;
}

export type ErrorCheckMode = 'immediate' | 'end' | 'off';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  schema: 1;
  errorCheck: ErrorCheckMode;
  showRemainingCounts: boolean;
  autoNotes: boolean;
  autoRemoveNotes: boolean;
  highlightConflicts: boolean;
  highlightSameDigits: boolean;
  /** Podbarvit řádek, sloupec a blok vybrané buňky. */
  highlightPeers: boolean;
  /** Podbarvit klec vybrané buňky (killer). */
  highlightCage: boolean;
  theme: ThemeMode;
  lastBackupAt?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  schema: 1,
  errorCheck: 'immediate',
  showRemainingCounts: true,
  autoNotes: false,
  autoRemoveNotes: true,
  highlightConflicts: true,
  highlightSameDigits: true,
  highlightPeers: true,
  highlightCage: true,
  theme: 'system',
};

export interface BackupFile {
  app: 'sudoku-cz';
  format: 1;
  exportedAt: string;
  settings: Settings;
  games: SavedGame[];
  completed: CompletedRecord[];
}

export function filledPercent(givens: GridString, values: GridString): number {
  let toFill = 0;
  let filled = 0;
  for (let i = 0; i < 81; i++) {
    if (givens[i] !== '0') continue;
    toFill++;
    if (values[i] !== '0') filled++;
  }
  return toFill ? Math.round((filled / toFill) * 100) : 100;
}

export function summarize(g: SavedGame): GameSummary {
  return {
    id: g.id,
    kind: g.puzzle.kind,
    difficulty: g.puzzle.difficulty,
    givens: g.puzzle.givens,
    values: g.values,
    cages: g.puzzle.cages,
    filledPercent: filledPercent(g.puzzle.givens, g.values),
    elapsedMs: g.elapsedMs,
    mistakes: g.mistakes,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

const isGrid = (s: unknown): s is string => typeof s === 'string' && /^[0-9]{81}$/.test(s);
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Ověří (a případně převede ze starší verze) uloženou hru. Neplatná data → null. */
export function migrateGame(raw: unknown): SavedGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Partial<SavedGame>;
  if (typeof g.id !== 'string' || !g.puzzle || !isGrid(g.values)) return null;
  const p = g.puzzle;
  if (!isGrid(p.givens) || !isGrid(p.solution) || (p.kind !== 'classic' && p.kind !== 'killer')) return null;
  if (p.kind === 'killer' && !Array.isArray(p.cages)) return null;
  const notes = Array.isArray(g.notes) && g.notes.length === 81 ? g.notes.map((n) => (isNum(n) ? n & 0x1ff : 0)) : new Array(81).fill(0);
  const history = Array.isArray(g.history) ? g.history.filter((m) => m && Array.isArray(m.changes)) : [];
  return {
    schema: 1,
    id: g.id,
    puzzle: p,
    values: g.values,
    notes,
    history,
    historyIndex: isNum(g.historyIndex) ? Math.min(Math.max(0, g.historyIndex), history.length) : history.length,
    elapsedMs: isNum(g.elapsedMs) ? g.elapsedMs : 0,
    mistakes: isNum(g.mistakes) ? g.mistakes : 0,
    hintsUsed: isNum(g.hintsUsed) ? g.hintsUsed : 0,
    status: g.status === 'completed' ? 'completed' : 'playing',
    createdAt: isNum(g.createdAt) ? g.createdAt : Date.now(),
    updatedAt: isNum(g.updatedAt) ? g.updatedAt : Date.now(),
    completedAt: isNum(g.completedAt) ? g.completedAt : undefined,
  };
}

export function migrateCompleted(raw: unknown): CompletedRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<CompletedRecord>;
  if (typeof r.id !== 'string' || !isNum(r.timeMs) || !r.kind || !r.difficulty) return null;
  return {
    id: r.id,
    kind: r.kind,
    difficulty: r.difficulty,
    timeMs: r.timeMs,
    mistakes: isNum(r.mistakes) ? r.mistakes : 0,
    hintsUsed: isNum(r.hintsUsed) ? r.hintsUsed : 0,
    completedAt: isNum(r.completedAt) ? r.completedAt : Date.now(),
  };
}

export function migrateSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const r = raw as Partial<Settings>;
  const s = { ...DEFAULT_SETTINGS, ...r, schema: 1 as const };
  // Dřív jeden přepínač pro řádek/sloupec/blok i klec → klec převezme jeho hodnotu.
  if (r.highlightCage === undefined && typeof r.highlightPeers === 'boolean') s.highlightCage = r.highlightPeers;
  if (!['immediate', 'end', 'off'].includes(s.errorCheck)) s.errorCheck = DEFAULT_SETTINGS.errorCheck;
  if (!['system', 'light', 'dark'].includes(s.theme)) s.theme = 'system';
  return s;
}
