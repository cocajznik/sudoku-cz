import { ALL, UNITS, bit, cageIndexOf, gridToString, parseGrid, peersWithCages } from '../engine/grid';
import type { Cage, Puzzle } from '../engine/types';
import type { CellChange, Move, MoveKind, SavedGame } from '../storage/schema';

export interface MoveResult {
  move: Move;
  /** Vložené číslo neodpovídá řešení. */
  wrong: boolean;
  /** Tímto tahem byla hádanka vyřešena. */
  completed: boolean;
}

export interface MoveOptions {
  autoRemoveNotes?: boolean;
}

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/**
 * Stav jedné rozehrané hry – čistá logika bez DOM.
 * Každá změna se zapisuje jako tah (Move) se seznamem změn buněk, což umožňuje undo/redo.
 */
export class GameModel {
  readonly id: string;
  readonly puzzle: Puzzle;
  readonly givens: Uint8Array;
  readonly solution: Uint8Array;
  readonly cages?: Cage[];
  readonly cageOf: Int16Array;
  readonly peers: number[][];
  values: Uint8Array;
  notes: Uint16Array;
  history: Move[];
  historyIndex: number;
  elapsedMs: number;
  mistakes: number;
  hintsUsed: number;
  status: 'playing' | 'completed';
  createdAt: number;
  updatedAt: number;
  completedAt?: number;

  private constructor(saved: SavedGame) {
    this.id = saved.id;
    this.puzzle = saved.puzzle;
    this.givens = parseGrid(saved.puzzle.givens);
    this.solution = parseGrid(saved.puzzle.solution);
    this.cages = saved.puzzle.cages;
    this.cageOf = cageIndexOf(this.cages);
    this.peers = peersWithCages(this.cages);
    this.values = parseGrid(saved.values);
    for (let i = 0; i < 81; i++) if (this.givens[i]) this.values[i] = this.givens[i];
    this.notes = Uint16Array.from(saved.notes);
    this.history = saved.history;
    this.historyIndex = saved.historyIndex;
    this.elapsedMs = saved.elapsedMs;
    this.mistakes = saved.mistakes;
    this.hintsUsed = saved.hintsUsed;
    this.status = saved.status;
    this.createdAt = saved.createdAt;
    this.updatedAt = saved.updatedAt;
    this.completedAt = saved.completedAt;
  }

  static create(puzzle: Puzzle, now = Date.now()): GameModel {
    return new GameModel({
      schema: 1,
      id: newId(),
      puzzle,
      values: puzzle.givens,
      notes: new Array(81).fill(0),
      history: [],
      historyIndex: 0,
      elapsedMs: 0,
      mistakes: 0,
      hintsUsed: 0,
      status: 'playing',
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromSaved(saved: SavedGame): GameModel {
    return new GameModel(saved);
  }

  toSaved(): SavedGame {
    return {
      schema: 1,
      id: this.id,
      puzzle: this.puzzle,
      values: gridToString(this.values),
      notes: Array.from(this.notes),
      history: this.history,
      historyIndex: this.historyIndex,
      elapsedMs: Math.round(this.elapsedMs),
      mistakes: this.mistakes,
      hintsUsed: this.hintsUsed,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      completedAt: this.completedAt,
    };
  }

  isGiven(i: number): boolean {
    return this.givens[i] !== 0;
  }

  get canUndo(): boolean {
    return this.historyIndex > 0 && this.status === 'playing';
  }

  get canRedo(): boolean {
    return this.historyIndex < this.history.length && this.status === 'playing';
  }

  // ——— tahy ———

  /** Vloží číslici. Stejná číslice ve stejné buňce ji smaže. */
  setValue(cell: number, digit: number, opts: MoveOptions = {}, kind: MoveKind = 'value'): MoveResult | null {
    if (this.status !== 'playing' || this.isGiven(cell)) return null;
    if (this.values[cell] === digit && kind === 'value') return this.erase(cell);
    const changes: CellChange[] = [{ cell, v0: this.values[cell], v1: digit, n0: this.notes[cell], n1: 0 }];
    if (opts.autoRemoveNotes ?? true) {
      const b = bit(digit);
      for (const p of this.peers[cell]) {
        if (!this.values[p] && this.notes[p] & b) {
          changes.push({ cell: p, v0: 0, v1: 0, n0: this.notes[p], n1: this.notes[p] & ~b });
        }
      }
    }
    const wrong = digit !== this.solution[cell];
    if (wrong) this.mistakes++;
    return this.commit({ kind, changes }, wrong);
  }

  toggleNote(cell: number, digit: number): MoveResult | null {
    if (this.status !== 'playing' || this.values[cell]) return null;
    const n0 = this.notes[cell];
    return this.commit({ kind: 'note', changes: [{ cell, v0: 0, v1: 0, n0, n1: n0 ^ bit(digit) }] }, false);
  }

  erase(cell: number): MoveResult | null {
    if (this.status !== 'playing' || this.isGiven(cell)) return null;
    if (!this.values[cell] && !this.notes[cell]) return null;
    return this.commit(
      { kind: 'erase', changes: [{ cell, v0: this.values[cell], v1: 0, n0: this.notes[cell], n1: 0 }] },
      false,
    );
  }

  /** Doplní do všech prázdných buněk všechny kandidáty, které nejsou vyloučeny vyplněnými čísly. */
  fillAllNotes(): MoveResult | null {
    if (this.status !== 'playing') return null;
    const changes: CellChange[] = [];
    for (let i = 0; i < 81; i++) {
      if (this.values[i]) continue;
      const n1 = this.candidatesOf(i);
      if (n1 !== this.notes[i]) changes.push({ cell: i, v0: 0, v1: 0, n0: this.notes[i], n1 });
    }
    if (!changes.length) return null;
    return this.commit({ kind: 'autonotes', changes }, false);
  }

  /** Smaže všechny poznámky (jeden tah, jde vrátit). */
  clearAllNotes(): MoveResult | null {
    if (this.status !== 'playing') return null;
    const changes: CellChange[] = [];
    for (let i = 0; i < 81; i++) {
      if (this.notes[i]) changes.push({ cell: i, v0: this.values[i], v1: this.values[i], n0: this.notes[i], n1: 0 });
    }
    if (!changes.length) return null;
    return this.commit({ kind: 'clearnotes', changes }, false);
  }

  /**
   * Jsou zapnutí automatičtí kandidáti? Ano, pokud poslední hromadná akce s poznámkami
   * bylo jejich doplnění (a v mřížce nějaké poznámky zůstaly).
   */
  get autoNotesShown(): boolean {
    if (!this.notes.some((n) => n !== 0)) return false;
    for (let k = this.historyIndex - 1; k >= 0; k--) {
      const kind = this.history[k].kind;
      if (kind === 'autonotes') return true;
      if (kind === 'clearnotes') return false;
    }
    return false;
  }

  /**
   * Tlačítko Kandidáti: zapne / vypne automatické kandidáty.
   * Vypnutí hned po zapnutí vrátí poznámky přesně do stavu před zapnutím (jako Zpět);
   * po dalších tazích smaže všechny poznámky.
   */
  toggleAllNotes(): 'shown' | 'hidden' | null {
    if (this.status !== 'playing') return null;
    if (!this.autoNotesShown) return this.fillAllNotes() ? 'shown' : null;
    if (this.history[this.historyIndex - 1]?.kind === 'autonotes') {
      this.undo();
      return 'hidden';
    }
    return this.clearAllNotes() ? 'hidden' : null;
  }

  /** Nápověda: vyplní správnou číslici (počítá se jako použitá nápověda). */
  reveal(cell: number, opts: MoveOptions = {}, countHint = true): MoveResult | null {
    if (this.status !== 'playing' || this.isGiven(cell)) return null;
    if (this.values[cell] === this.solution[cell]) return null;
    if (countHint) this.hintsUsed++;
    return this.setValue(cell, this.solution[cell], opts, 'hint');
  }

  /** Smaže všechna chybně vyplněná čísla jedním tahem. */
  eraseWrong(): MoveResult | null {
    if (this.status !== 'playing') return null;
    const changes: CellChange[] = [];
    for (let i = 0; i < 81; i++)
      if (this.isWrong(i)) changes.push({ cell: i, v0: this.values[i], v1: 0, n0: this.notes[i], n1: 0 });
    if (!changes.length) return null;
    return this.commit({ kind: 'erase', changes }, false);
  }

  undo(): Move | null {
    if (!this.canUndo) return null;
    const move = this.history[--this.historyIndex];
    for (let k = move.changes.length - 1; k >= 0; k--) {
      const c = move.changes[k];
      this.values[c.cell] = c.v0;
      this.notes[c.cell] = c.n0;
    }
    this.touch();
    return move;
  }

  redo(): Move | null {
    if (!this.canRedo) return null;
    const move = this.history[this.historyIndex++];
    this.apply(move);
    this.touch();
    return move;
  }

  private apply(move: Move): void {
    for (const c of move.changes) {
      this.values[c.cell] = c.v1;
      this.notes[c.cell] = c.n1;
    }
  }

  private commit(move: Move, wrong: boolean): MoveResult {
    this.apply(move);
    this.history.length = this.historyIndex;
    this.history.push(move);
    this.historyIndex = this.history.length;
    this.touch();
    let completed = false;
    if (this.isSolved()) {
      this.status = 'completed';
      this.completedAt = Date.now();
      completed = true;
    }
    return { move, wrong, completed };
  }

  private touch(): void {
    this.updatedAt = Date.now();
  }

  // ——— dotazy ———

  /** Kandidáti buňky podle vyplněných čísel (řádek, sloupec, blok, klec). */
  candidatesOf(cell: number): number {
    let m = ALL;
    for (const p of this.peers[cell]) if (this.values[p]) m &= ~bit(this.values[p]);
    return m;
  }

  isFull(): boolean {
    for (let i = 0; i < 81; i++) if (!this.values[i]) return false;
    return true;
  }

  isSolved(): boolean {
    for (let i = 0; i < 81; i++) if (this.values[i] !== this.solution[i]) return false;
    return true;
  }

  isWrong(cell: number): boolean {
    return this.values[cell] !== 0 && this.values[cell] !== this.solution[cell];
  }

  wrongCells(): number[] {
    const out: number[] = [];
    for (let i = 0; i < 81; i++) if (this.isWrong(i)) out.push(i);
    return out;
  }

  /** Buňky v konfliktu: stejná číslice v jednotce nebo kleci, případně překročený součet klece. */
  conflicts(): Set<number> {
    const out = new Set<number>();
    for (const unit of UNITS) this.markDuplicates(unit, out);
    if (this.cages) {
      for (const cage of this.cages) {
        this.markDuplicates(cage.cells, out);
        let sum = 0;
        let filled = 0;
        for (const c of cage.cells) {
          sum += this.values[c];
          if (this.values[c]) filled++;
        }
        if (sum > cage.sum || (filled === cage.cells.length && sum !== cage.sum)) {
          for (const c of cage.cells) if (this.values[c] && !this.isGiven(c)) out.add(c);
        }
      }
    }
    return out;
  }

  private markDuplicates(cells: number[], out: Set<number>): void {
    const seen = new Map<number, number>();
    for (const c of cells) {
      const v = this.values[c];
      if (!v) continue;
      const prev = seen.get(v);
      if (prev !== undefined) {
        out.add(c);
        out.add(prev);
      } else seen.set(v, c);
    }
  }

  /** Kolikrát ještě číslice chybí (9 − počet výskytů). */
  remaining(digit: number): number {
    let n = 0;
    for (let i = 0; i < 81; i++) if (this.values[i] === digit) n++;
    return Math.max(0, 9 - n);
  }

  filledPercent(): number {
    let toFill = 0;
    let filled = 0;
    for (let i = 0; i < 81; i++) {
      if (this.givens[i]) continue;
      toFill++;
      if (this.values[i]) filled++;
    }
    return toFill ? Math.round((filled / toFill) * 100) : 100;
  }
}
