import { MASK_SUM, POPCOUNT, digitsOf } from './grid';

/** COMBOS[n][s] = všechny masky n různých číslic se součtem s. */
export const COMBOS: number[][][] = [];
for (let n = 0; n <= 9; n++) {
  COMBOS.push([]);
  for (let s = 0; s <= 45; s++) COMBOS[n].push([]);
}
COMBOS[0][0].push(0);
for (let m = 1; m < 512; m++) COMBOS[POPCOUNT[m]][MASK_SUM[m]].push(m);

const allowedCache = new Uint16Array(10 * 46 * 512).fill(0xffff);

/**
 * Sjednocení číslic, které se mohou objevit v dosud prázdných buňkách klece,
 * když zbývá `count` buněk se součtem `sum` a číslice `placed` jsou již použité.
 */
export function cageAllowedMask(count: number, sum: number, placed: number): number {
  if (count < 0 || count > 9 || sum < 0 || sum > 45) return 0;
  const key = (count * 46 + sum) * 512 + placed;
  let v = allowedCache[key];
  if (v !== 0xffff) return v;
  v = 0;
  for (const m of COMBOS[count][sum]) if ((m & placed) === 0) v |= m;
  allowedCache[key] = v;
  return v;
}

export interface CombinationQuery {
  /** Číslice, které v kombinaci být nesmí. */
  exclude?: number;
  /** Číslice, které v kombinaci být musí (např. už vložené do klece). */
  include?: number;
}

export interface CombinationResult {
  digits: number[];
  mask: number;
  /** false = kombinace je vyloučena (obsahuje zakázané nebo chybí povinné číslo). */
  possible: boolean;
}

/** Kalkulačka kombinací: všechny kombinace `size` různých číslic se součtem `sum`. */
export function combinations(size: number, sum: number, q: CombinationQuery = {}): CombinationResult[] {
  if (size < 1 || size > 9 || sum < 1 || sum > 45) return [];
  const exclude = q.exclude ?? 0;
  const include = q.include ?? 0;
  return COMBOS[size][sum]
    .map((mask) => ({
      mask,
      digits: digitsOf(mask),
      possible: (mask & exclude) === 0 && (mask & include) === include,
    }))
    .sort((a, b) => a.digits.join('').localeCompare(b.digits.join('')));
}

/**
 * Omezí kandidáty buněk, jejichž součet je `sum`.
 * `distinct(a, b)` říká, zda buňky a, b musí mít různé hodnoty.
 * Vrací nové masky (stejné pořadí jako `cells`), null pokud nemá řešení,
 * nebo undefined, pokud bylo prohledávání příliš velké.
 */
export function restrictSum(
  cells: number[],
  sum: number,
  cand: ArrayLike<number>,
  distinct: (a: number, b: number) => boolean,
  required = 0,
  nodeLimit = 200_000,
): Uint16Array | null | undefined {
  const n = cells.length;
  const order = cells.map((_, k) => k).sort((a, b) => POPCOUNT[cand[cells[a]]] - POPCOUNT[cand[cells[b]]]);
  const oc = order.map((k) => cells[k]);
  const masks = oc.map((c) => cand[c]);
  const minD = masks.map((m) => (m ? 31 - Math.clz32(m & -m) + 1 : 99));
  const maxD = masks.map((m) => (m ? 32 - Math.clz32(m) : -99));
  // suffix bounds
  const sufMin = new Array(n + 1).fill(0);
  const sufMax = new Array(n + 1).fill(0);
  for (let k = n - 1; k >= 0; k--) {
    sufMin[k] = sufMin[k + 1] + minD[k];
    sufMax[k] = sufMax[k + 1] + maxD[k];
  }
  const dist: boolean[][] = [];
  for (let a = 0; a < n; a++) {
    dist.push([]);
    for (let b = 0; b < n; b++) dist[a].push(a !== b && distinct(oc[a], oc[b]));
  }
  const found = new Uint16Array(n);
  const vals = new Array(n).fill(0);
  let nodes = 0;
  let aborted = false;
  let any = false;

  const rec = (k: number, rem: number, usedAll: number): void => {
    if (aborted) return;
    if (++nodes > nodeLimit) {
      aborted = true;
      return;
    }
    if (k === n) {
      if (rem !== 0 || (usedAll & required) !== required) return;
      any = true;
      for (let j = 0; j < n; j++) found[j] |= 1 << (vals[j] - 1);
      return;
    }
    if (rem < sufMin[k] || rem > sufMax[k]) return;
    let m = masks[k];
    while (m) {
      const b = m & -m;
      m ^= b;
      const d = 31 - Math.clz32(b) + 1;
      if (d > rem) break;
      let ok = true;
      for (let j = 0; j < k; j++) {
        if (dist[k][j] && vals[j] === d) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      vals[k] = d;
      rec(k + 1, rem - d, usedAll | b);
    }
  };
  rec(0, sum, 0);
  if (aborted) return undefined;
  if (!any) return null;
  const out = new Uint16Array(n);
  for (let j = 0; j < n; j++) out[order[j]] = found[j];
  return out;
}
