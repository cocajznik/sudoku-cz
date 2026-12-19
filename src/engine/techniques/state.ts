import { ALL, IS_PEER, bit, cageIndexOf, peersWithCages } from '../grid';
import type { Cage, Elimination, Step, TechniqueId } from '../types';

/** Stav logického řešiče: hodnoty + kandidáti. */
export interface LogicState {
  grid: Uint8Array;
  cand: Uint16Array;
  cages?: Cage[];
  cageOf: Int16Array;
  /** Sousedé včetně spoluhráčů v kleci. */
  peers: number[][];
}

/** Filtr nálezů techniky: false = hledat dál. */
export type Accept = (step: Step) => boolean;

export function createLogicState(values: ArrayLike<number>, cages?: Cage[]): LogicState {
  const grid = new Uint8Array(81);
  const cand = new Uint16Array(81);
  const peers = peersWithCages(cages);
  for (let i = 0; i < 81; i++) grid[i] = values[i] || 0;
  for (let i = 0; i < 81; i++) {
    if (grid[i]) continue;
    let m = ALL;
    for (const p of peers[i]) if (grid[p]) m &= ~bit(grid[p]);
    cand[i] = m;
  }
  return { grid, cand, cages, cageOf: cageIndexOf(cages), peers };
}

export function cloneState(s: LogicState): LogicState {
  return { ...s, grid: s.grid.slice(), cand: s.cand.slice() };
}

export function placeDigit(s: LogicState, cell: number, digit: number): void {
  const b = bit(digit);
  s.grid[cell] = digit;
  s.cand[cell] = 0;
  for (const p of s.peers[cell]) s.cand[p] &= ~b;
}

export function applyStep(s: LogicState, step: Step): void {
  for (const e of step.eliminations) s.cand[e.cell] &= ~e.digits;
  for (const p of step.placements) if (!s.grid[p.cell]) placeDigit(s, p.cell, p.digit);
}

/** Musí mít buňky a, b různé hodnoty? (stejná jednotka nebo stejná klec) */
export function mustDiffer(s: LogicState, a: number, b: number): boolean {
  if (IS_PEER[a][b]) return true;
  const k = s.cageOf[a];
  return k >= 0 && k === s.cageOf[b];
}

/** Vytvoří seznam eliminací – jen těch, které skutečně něco odstraní. */
export function collectEliminations(s: LogicState, cells: Iterable<number>, digits: number): Elimination[] {
  const out: Elimination[] = [];
  for (const c of cells) {
    if (s.grid[c]) continue;
    const d = s.cand[c] & digits;
    if (d) out.push({ cell: c, digits: d });
  }
  return out;
}

export function mergeEliminations(list: Elimination[]): Elimination[] {
  const map = new Map<number, number>();
  for (const e of list) map.set(e.cell, (map.get(e.cell) ?? 0) | e.digits);
  return [...map.entries()].map(([cell, digits]) => ({ cell, digits }));
}

export function makeStep(
  technique: TechniqueId,
  explanation: string,
  focusCells: number[],
  eliminations: Elimination[] = [],
  placements: { cell: number; digit: number }[] = [],
): Step {
  return { technique, explanation, focusCells, eliminations, placements };
}

/** Všechny k-prvkové kombinace pole. */
export function* kCombinations<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) {
    yield acc.slice();
    return;
  }
  for (let i = start; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* kCombinations(arr, k, i + 1, acc);
    acc.pop();
  }
}
