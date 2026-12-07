import { ALL, BOX_OF, COL_OF, POPCOUNT, ROW_OF, UNITS, bit } from './grid';
import { COMBOS, cageAllowedMask } from './killer';
import type { Rng } from './rng';
import type { Cage } from './types';

export interface SearchOptions {
  cages?: Cage[];
  /** Zastavit po nalezení tolika řešení (výchozí 2). */
  limit?: number;
  /** Náhodné pořadí číslic (pro generování plných řešení). */
  rng?: Rng;
  /** Maximální počet uzlů; po překročení se hledání přeruší (aborted = true). */
  maxNodes?: number;
  /**
   * Volitelné povolené masky buněk (např. kandidáti po logické redukci).
   * Musí být „sound“ – nesmí vyloučit žádné skutečné řešení.
   */
  allowed?: ArrayLike<number>;
}

export interface SearchResult {
  count: number;
  solutions: Uint8Array[];
  aborted: boolean;
  nodes: number;
}

/**
 * Backtracking nad bitmaskami: vždy větví na buňce s nejmenším počtem kandidátů (MRV),
 * v každém uzlu dosazuje skryté jedničky. U killeru prořezává podle kombinací součtů klecí.
 */
export function searchSolutions(givens: ArrayLike<number>, opts: SearchOptions = {}): SearchResult {
  const limit = opts.limit ?? 2;
  const maxNodes = opts.maxNodes ?? Infinity;
  const rng = opts.rng;
  const cages = opts.cages;

  const grid = new Uint8Array(81);
  const rowM = new Uint16Array(9);
  const colM = new Uint16Array(9);
  const boxM = new Uint16Array(9);
  const cageOf = new Int16Array(81).fill(-1);
  const nc = cages ? cages.length : 0;
  const cCount = new Int8Array(nc);
  const cRem = new Int16Array(nc);
  const cPlaced = new Uint16Array(nc);

  const result: SearchResult = { count: 0, solutions: [], aborted: false, nodes: 0 };

  if (cages) {
    cages.forEach((cage, k) => {
      for (const c of cage.cells) cageOf[c] = k;
      cCount[k] = cage.cells.length;
      cRem[k] = cage.sum;
    });
  }

  for (let i = 0; i < 81; i++) {
    const v = givens[i];
    if (!v) continue;
    const b = bit(v);
    const r = ROW_OF[i];
    const c = COL_OF[i];
    const x = BOX_OF[i];
    if ((rowM[r] | colM[c] | boxM[x]) & b) return result;
    const k = cageOf[i];
    if (k >= 0) {
      if (cPlaced[k] & b) return result;
      cPlaced[k] |= b;
      cCount[k]--;
      cRem[k] -= v;
      if (cRem[k] < 0) return result;
    }
    grid[i] = v;
    rowM[r] |= b;
    colM[c] |= b;
    boxM[x] |= b;
  }
  if (cages) {
    for (let k = 0; k < nc; k++) {
      if (cCount[k] === 0 ? cRem[k] !== 0 : cageAllowedMask(cCount[k], cRem[k], cPlaced[k]) === 0) return result;
    }
  }

  const allowed = new Uint16Array(81).fill(ALL);
  if (opts.allowed) for (let i = 0; i < 81; i++) if (!grid[i]) allowed[i] = opts.allowed[i];

  const candOf = (i: number): number => {
    let m = allowed[i] & ~(rowM[ROW_OF[i]] | colM[COL_OF[i]] | boxM[BOX_OF[i]]);
    const k = cageOf[i];
    if (k >= 0) m &= cageAllowedMask(cCount[k], cRem[k], cPlaced[k]);
    return m;
  };
  const place = (i: number, d: number): void => {
    const b = bit(d);
    grid[i] = d;
    rowM[ROW_OF[i]] |= b;
    colM[COL_OF[i]] |= b;
    boxM[BOX_OF[i]] |= b;
    const k = cageOf[i];
    if (k >= 0) {
      cCount[k]--;
      cRem[k] -= d;
      cPlaced[k] |= b;
    }
  };
  const unplace = (i: number, d: number): void => {
    const b = bit(d);
    grid[i] = 0;
    rowM[ROW_OF[i]] &= ~b;
    colM[COL_OF[i]] &= ~b;
    boxM[BOX_OF[i]] &= ~b;
    const k = cageOf[i];
    if (k >= 0) {
      cCount[k]++;
      cRem[k] += d;
      cPlaced[k] &= ~b;
    }
  };

  const cand = new Uint16Array(81);
  const trail: number[] = [];
  const allowTrail: number[] = [];

  // Vrací true, když se má hledání zastavit.
  const rec = (): boolean => {
    if (++result.nodes > maxNodes) {
      result.aborted = true;
      return true;
    }
    const mark = trail.length;
    const amark = allowTrail.length;
    // Propagace: nahé a skryté jedničky, dokud se něco mění.
    for (;;) {
      let best = -1;
      let bestCount = 10;
      let progress = false;
      for (let i = 0; i < 81; i++) {
        if (grid[i]) continue;
        const m = candOf(i);
        cand[i] = m;
        const c = POPCOUNT[m];
        if (c === 0) {
          undo(mark, amark);
          return false;
        }
        if (c === 1) {
          place(i, 31 - Math.clz32(m) + 1);
          trail.push(i);
          progress = true;
        } else if (c < bestCount) {
          bestCount = c;
          best = i;
        }
      }
      if (progress) continue;
      // Skryté jedničky v jednotkách.
      for (let u = 0; u < 27 && !progress; u++) {
        let once = 0;
        let twice = 0;
        let filled = 0;
        const unit = UNITS[u];
        for (let j = 0; j < 9; j++) {
          const i = unit[j];
          if (grid[i]) {
            filled |= bit(grid[i]);
            continue;
          }
          const m = cand[i];
          twice |= once & m;
          once |= m;
        }
        if ((once | filled) !== ALL) {
          undo(mark, amark);
          return false;
        }
        const singles = once & ~twice & ~filled;
        if (singles) {
          for (let j = 0; j < 9; j++) {
            const i = unit[j];
            if (!grid[i] && cand[i] & singles) {
              const d = 31 - Math.clz32(cand[i] & singles) + 1;
              place(i, d);
              trail.push(i);
              progress = true;
              break;
            }
          }
        }
      }
      if (progress) continue;

      // Klece: proveditelné kombinace vzhledem ke kandidátům buněk; povinná číslice s jediným místem.
      if (cages) {
        for (let k = 0; k < nc && !progress; k++) {
          const cnt = cCount[k];
          if (cnt < 2) continue;
          const cells = cages[k].cells;
          let union = 0;
          for (const i of cells) if (!grid[i]) union |= cand[i];
          let fUnion = 0;
          let fReq = ALL;
          const pl = cPlaced[k];
          for (const m of COMBOS[cnt][cRem[k]]) {
            if (m & pl || m & ~union) continue;
            fUnion |= m;
            fReq &= m;
          }
          if (!fUnion) {
            undo(mark, amark);
            return false;
          }
          for (const i of cells) {
            if (!grid[i] && cand[i] & ~fUnion) {
              allowTrail.push(i, allowed[i]);
              allowed[i] &= fUnion;
              progress = true;
            }
          }
          if (progress) break;
          let req = fReq;
          while (req) {
            const b = req & -req;
            req ^= b;
            let pos = -1;
            let n = 0;
            for (const i of cells) {
              if (!grid[i] && cand[i] & b) {
                pos = i;
                n++;
              }
            }
            if (n === 0) {
              undo(mark, amark);
              return false;
            }
            if (n === 1) {
              place(pos, 31 - Math.clz32(b) + 1);
              trail.push(pos);
              progress = true;
              break;
            }
          }
        }
        if (progress) continue;
      }

      if (best === -1) {
        // Vše vyplněno – u killeru zkontrolovat součty (jsou zaručeny maskami, ale pro jistotu).
        result.count++;
        if (result.solutions.length < limit) result.solutions.push(grid.slice());
        undo(mark, amark);
        return result.count >= limit;
      }
      let m = cand[best];
      const digits: number[] = [];
      while (m) {
        const b = m & -m;
        m ^= b;
        digits.push(31 - Math.clz32(b) + 1);
      }
      if (rng) rng.shuffle(digits);
      for (const d of digits) {
        place(best, d);
        const stop = rec();
        unplace(best, d);
        if (stop) {
          undo(mark, amark);
          return true;
        }
      }
      undo(mark, amark);
      return false;
    }
  };
  const undo = (mark: number, amark: number): void => {
    while (trail.length > mark) {
      const i = trail.pop()!;
      unplace(i, grid[i]);
    }
    while (allowTrail.length > amark) {
      const old = allowTrail.pop()!;
      const i = allowTrail.pop()!;
      allowed[i] = old;
    }
  };

  rec();
  return result;
}

export function countSolutions(givens: ArrayLike<number>, cages?: Cage[], limit = 2): number {
  return searchSolutions(givens, { cages, limit }).count;
}

export function solve(givens: ArrayLike<number>, cages?: Cage[]): Uint8Array | null {
  const r = searchSolutions(givens, { cages, limit: 1 });
  return r.solutions[0] ?? null;
}

export function hasUniqueSolution(givens: ArrayLike<number>, cages?: Cage[]): boolean {
  return countSolutions(givens, cages, 2) === 1;
}

/** Náhodné plné řešení klasického sudoku. */
export function randomSolution(rng: Rng): Uint8Array {
  const r = searchSolutions(new Uint8Array(81), { limit: 1, rng });
  return r.solutions[0];
}
