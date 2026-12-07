import { gridToString, parseGrid, puzzleId } from './grid';
import type { Rng } from './rng';
import type { Cage, Puzzle } from './types';

function remap(s: string, oldIndexOf: (i: number) => number, digit: (d: number) => number): string {
  const g = parseGrid(s);
  const out = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    const v = g[oldIndexOf(i)];
    out[i] = v ? digit(v) : 0;
  }
  return gridToString(out);
}

/**
 * Klasické sudoku: permutace číslic, řádků v pásu, pásů, sloupců ve sloupcovém pásu,
 * sloupcových pásů a transpozice. Zachovává jednoznačnost i obtížnost.
 */
export function transformClassic(p: Puzzle, rng: Rng): Puzzle {
  const lines = (): number[] => {
    const bands = rng.shuffle([0, 1, 2]);
    const out: number[] = [];
    for (const b of bands) for (const r of rng.shuffle([0, 1, 2])) out.push(b * 3 + r);
    return out;
  };
  const rows = lines();
  const cols = lines();
  const transpose = rng.next() < 0.5;
  const perm = [0, ...rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])];
  const oldIndexOf = (i: number): number => {
    let r = rows[Math.floor(i / 9)];
    let c = cols[i % 9];
    if (transpose) [r, c] = [c, r];
    return r * 9 + c;
  };
  const givens = remap(p.givens, oldIndexOf, (d) => perm[d]);
  return {
    ...p,
    id: puzzleId(givens),
    givens,
    solution: remap(p.solution, oldIndexOf, (d) => perm[d]),
  };
}

/**
 * Killer: jen symetrie čtverce (rotace, zrcadlení – zachovávají souvislost klecí i bloky)
 * a záměna d → 10 − d (součet klece s n buňkami se změní na 10n − součet).
 */
export function transformKiller(p: Puzzle, rng: Rng): Puzzle {
  const variant = rng.int(8);
  const complement = rng.next() < 0.5;
  // mapování nového (r, c) na staré
  const fwd = (r: number, c: number): [number, number] => {
    switch (variant) {
      case 0: return [r, c];
      case 1: return [c, 8 - r];
      case 2: return [8 - r, 8 - c];
      case 3: return [8 - c, r];
      case 4: return [r, 8 - c];
      case 5: return [8 - r, c];
      case 6: return [c, r];
      default: return [8 - c, 8 - r];
    }
  };
  const oldIndexOf = (i: number): number => {
    const [r, c] = fwd(Math.floor(i / 9), i % 9);
    return r * 9 + c;
  };
  const newIndexOf = new Int16Array(81);
  for (let i = 0; i < 81; i++) newIndexOf[oldIndexOf(i)] = i;
  const digit = (d: number): number => (complement ? 10 - d : d);
  const cages: Cage[] = (p.cages ?? [])
    .map((cage) => ({
      cells: cage.cells.map((c) => newIndexOf[c]).sort((a, b) => a - b),
      sum: complement ? 10 * cage.cells.length - cage.sum : cage.sum,
    }))
    .sort((a, b) => a.cells[0] - b.cells[0]);
  const givens = remap(p.givens, oldIndexOf, digit);
  return {
    ...p,
    id: puzzleId(givens, cages),
    givens,
    solution: remap(p.solution, oldIndexOf, digit),
    cages,
  };
}
