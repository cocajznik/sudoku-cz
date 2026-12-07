import type { Cage, GridString } from './types';

export const ALL = 0x1ff;

export const ROW_OF = new Uint8Array(81);
export const COL_OF = new Uint8Array(81);
export const BOX_OF = new Uint8Array(81);

/** 27 jednotek: 0–8 řádky, 9–17 sloupce, 18–26 bloky. */
export const UNITS: number[][] = [];
/** Pro každou buňku indexy jejích tří jednotek [řádek, sloupec, blok]. */
export const UNITS_OF: number[][] = [];
/** 20 sousedů každé buňky (stejný řádek, sloupec nebo blok). */
export const PEERS: number[][] = [];
export const IS_PEER: boolean[][] = [];

for (let i = 0; i < 81; i++) {
  const r = Math.floor(i / 9);
  const c = i % 9;
  ROW_OF[i] = r;
  COL_OF[i] = c;
  BOX_OF[i] = Math.floor(r / 3) * 3 + Math.floor(c / 3);
}
for (let u = 0; u < 27; u++) UNITS.push([]);
for (let i = 0; i < 81; i++) {
  UNITS[ROW_OF[i]].push(i);
  UNITS[9 + COL_OF[i]].push(i);
  UNITS[18 + BOX_OF[i]].push(i);
  UNITS_OF.push([ROW_OF[i], 9 + COL_OF[i], 18 + BOX_OF[i]]);
}
for (let i = 0; i < 81; i++) {
  const set = new Set<number>();
  for (const u of UNITS_OF[i]) for (const j of UNITS[u]) if (j !== i) set.add(j);
  PEERS.push([...set].sort((a, b) => a - b));
  const row: boolean[] = new Array(81).fill(false);
  for (const j of set) row[j] = true;
  IS_PEER.push(row);
}

export const POPCOUNT = new Uint8Array(512);
export const MASK_SUM = new Uint8Array(512);
for (let m = 1; m < 512; m++) {
  POPCOUNT[m] = POPCOUNT[m >> 1] + (m & 1);
  let s = 0;
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) s += d;
  MASK_SUM[m] = s;
}

export const bit = (d: number): number => 1 << (d - 1);

export function digitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << (d - 1))) out.push(d);
  return out;
}

/** Nejnižší číslice v masce (předpokládá mask != 0). */
export function lowestDigit(mask: number): number {
  return 31 - Math.clz32(mask & -mask) + 1;
}

export function parseGrid(s: GridString): Uint8Array {
  if (s.length !== 81) throw new Error('Mřížka musí mít 81 znaků');
  const g = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    const ch = s.charCodeAt(i);
    g[i] = ch >= 49 && ch <= 57 ? ch - 48 : 0;
  }
  return g;
}

export function gridToString(g: ArrayLike<number>): GridString {
  let s = '';
  for (let i = 0; i < 81; i++) s += String(g[i] || 0);
  return s;
}

/** Lidský zápis buňky: R3S5 = řádek 3, sloupec 5. */
export function cellName(i: number): string {
  return `R${ROW_OF[i] + 1}S${COL_OF[i] + 1}`;
}

export function unitName(u: number): string {
  if (u < 9) return `řádku ${u + 1}`;
  if (u < 18) return `sloupci ${u - 9 + 1}`;
  return `bloku ${u - 18 + 1}`;
}

export function digitList(mask: number): string {
  return digitsOf(mask).join(', ');
}

/** Pro každou buňku index klece (nebo -1). */
export function cageIndexOf(cages: Cage[] | undefined): Int16Array {
  const out = new Int16Array(81).fill(-1);
  if (!cages) return out;
  cages.forEach((cage, k) => {
    for (const c of cage.cells) out[c] = k;
  });
  return out;
}

/** Sousedé buňky včetně spoluhráčů z klece (killer). */
export function peersWithCages(cages: Cage[] | undefined): number[][] {
  if (!cages) return PEERS;
  const cageOf = cageIndexOf(cages);
  return PEERS.map((p, i) => {
    const k = cageOf[i];
    if (k < 0) return p;
    const set = new Set(p);
    for (const j of cages[k].cells) if (j !== i) set.add(j);
    return [...set].sort((a, b) => a - b);
  });
}

/** Ověří, že plně vyplněná mřížka je platné řešení (případně i se součty klecí). */
export function isValidSolution(g: ArrayLike<number>, cages?: Cage[]): boolean {
  for (const unit of UNITS) {
    let m = 0;
    for (const i of unit) {
      const v = g[i];
      if (v < 1 || v > 9) return false;
      m |= bit(v);
    }
    if (m !== ALL) return false;
  }
  if (cages) {
    for (const cage of cages) {
      let m = 0;
      let s = 0;
      for (const i of cage.cells) {
        if (m & bit(g[i])) return false;
        m |= bit(g[i]);
        s += g[i];
      }
      if (s !== cage.sum) return false;
    }
  }
  return true;
}

/** Ortogonální sousedé buňky (pro souvislost klecí). */
export function orthoNeighbors(i: number): number[] {
  const r = ROW_OF[i];
  const c = COL_OF[i];
  const out: number[] = [];
  if (r > 0) out.push(i - 9);
  if (r < 8) out.push(i + 9);
  if (c > 0) out.push(i - 1);
  if (c < 8) out.push(i + 1);
  return out;
}

export function isConnected(cells: number[]): boolean {
  if (cells.length === 0) return false;
  const set = new Set(cells);
  const seen = new Set<number>([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const x = stack.pop()!;
    for (const n of orthoNeighbors(x)) {
      if (set.has(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === set.size;
}

/** FNV-1a hash → krátké hex id. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function puzzleId(givens: GridString, cages?: Cage[]): string {
  const cageKey = cages ? cages.map((c) => c.cells.join('.') + ':' + c.sum).join('|') : '';
  return hashString(givens + '#' + cageKey) + hashString(cageKey + givens);
}
