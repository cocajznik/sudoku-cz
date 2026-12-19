import type { GenerateOptions } from './generator';
import { bit, gridToString, isConnected, orthoNeighbors, puzzleId } from './grid';
import { costRange, hardestCost, logicSolve, type LogicResult } from './rating';
import { createRng, type Rng } from './rng';
import { randomSolution, searchSolutions } from './solver';
import type { Cage, Difficulty, Puzzle } from './types';

interface KillerProfile {
  /** [velikost, váha] */
  sizes: [number, number][];
  maxSize: number;
  /** Rozmezí, odkud se losuje počáteční počet předvyplněných čísel. */
  givens: [number, number];
  /** Maximální počet předvyplněných čísel včetně těch, která generátor přidá kvůli zlehčení. */
  maxGivens: number;
  /** Nejvíc vylučovacích kroků, které smí být potřeba mezi dvěma doplněnými čísly. */
  maxRun: number;
}

export const KILLER_PROFILES: Record<Difficulty, KillerProfile> = {
  easy: { sizes: [[2, 6], [3, 4]], maxSize: 3, givens: [22, 26], maxGivens: 34, maxRun: 2 },
  medium: { sizes: [[2, 5], [3, 5]], maxSize: 3, givens: [13, 17], maxGivens: 26, maxRun: 4 },
  hard: { sizes: [[2, 4], [3, 5], [4, 1]], maxSize: 4, givens: [6, 9], maxGivens: 18, maxRun: 8 },
  expert: { sizes: [[2, 3], [3, 5], [4, 3]], maxSize: 4, givens: [0, 3], maxGivens: 12, maxRun: 14 },
  diabolic: { sizes: [[2, 3], [3, 5], [4, 3]], maxSize: 4, givens: [0, 3], maxGivens: 12, maxRun: 14 },
};

function pickSize(rng: Rng, sizes: [number, number][]): number {
  const total = sizes.reduce((a, [, w]) => a + w, 0);
  let x = rng.next() * total;
  for (const [s, w] of sizes) {
    x -= w;
    if (x < 0) return s;
  }
  return sizes[sizes.length - 1][0];
}

/** Rozdělí mřížku na souvislé klece bez opakujících se číslic. */
export function partitionCages(solution: ArrayLike<number>, rng: Rng, profile: KillerProfile): number[][] {
  const owner = new Int16Array(81).fill(-1);
  const groups: number[][] = [];
  const freeNeighbors = (i: number): number => orthoNeighbors(i).filter((n) => owner[n] < 0).length;
  const allowSingles = profile.sizes.some(([s]) => s === 1);

  for (;;) {
    // Začni u volné buňky s nejméně volnými sousedy – omezuje izolované jednobuňkové klece.
    let start = -1;
    let best = 99;
    const order = rng.shuffle([...Array(81).keys()]);
    for (const i of order) {
      if (owner[i] >= 0) continue;
      const f = freeNeighbors(i);
      if (f < best) {
        best = f;
        start = i;
      }
    }
    if (start < 0) break;
    const target = pickSize(rng, profile.sizes);
    const g = [start];
    owner[start] = groups.length;
    let used = bit(solution[start]);
    while (g.length < target) {
      const frontier: number[] = [];
      for (const c of g)
        for (const n of orthoNeighbors(c))
          if (owner[n] < 0 && !(used & bit(solution[n])) && !frontier.includes(n)) frontier.push(n);
      if (!frontier.length) break;
      // Preferuj buňky s málo volnými sousedy (kompaktnější klece, méně zbytků).
      frontier.sort((a, b) => freeNeighbors(a) - freeNeighbors(b));
      const n = rng.next() < 0.6 ? frontier[0] : rng.pick(frontier);
      g.push(n);
      owner[n] = groups.length;
      used |= bit(solution[n]);
    }
    groups.push(g);
  }

  if (!allowSingles) {
    // Jednobuňkové klece připoj k sousední kleci (je-li to možné).
    for (let k = 0; k < groups.length; k++) {
      const g = groups[k];
      if (g.length !== 1) continue;
      const c = g[0];
      const options = rng.shuffle(orthoNeighbors(c).map((n) => owner[n]).filter((o) => o !== k));
      for (const o of options) {
        const og = groups[o];
        if (og.length >= profile.maxSize + 1) continue;
        if (og.some((x) => solution[x] === solution[c])) continue;
        og.push(c);
        owner[c] = o;
        groups[k] = [];
        break;
      }
    }
  }
  return groups.filter((g) => g.length > 0);
}

function toCages(groups: number[][], solution: ArrayLike<number>): Cage[] {
  return groups
    .map((g) => {
      const cells = [...g].sort((a, b) => a - b);
      return { cells, sum: cells.reduce((a, c) => a + solution[c], 0) };
    })
    .sort((a, b) => a.cells[0] - b.cells[0]);
}

/** Rozdělí skupinu na dvě souvislé části tak, aby buňka `seed` byla v jiné části než zbytek. */
function splitGroup(g: number[], seed: number, rng: Rng): [number[], number[]] | null {
  for (let tries = 0; tries < 12; tries++) {
    const targetSize = 1 + rng.int(Math.max(1, Math.floor(g.length / 2)));
    const part = [seed];
    const set = new Set(g);
    while (part.length < targetSize) {
      const fr = part.flatMap((c) => orthoNeighbors(c)).filter((n) => set.has(n) && !part.includes(n));
      if (!fr.length) break;
      part.push(rng.pick(fr));
    }
    const rest = g.filter((c) => !part.includes(c));
    if (rest.length && isConnected(rest) && isConnected(part)) return [part, rest];
  }
  return null;
}

/**
 * Najde rozdělení některé klece, po kterém alternativní řešení `alt` přestane splňovat součty.
 * Preferuje rozdělení na části velikosti ≥ 2 (nevytváří jednobuňkové klece = prozrazená čísla).
 */
function findBreakingSplit(
  groups: number[][],
  diffs: number[],
  solution: ArrayLike<number>,
  alt: ArrayLike<number>,
  rng: Rng,
): [number, number[], number[]] | null {
  const sum = (cells: number[], g: ArrayLike<number>): number => cells.reduce((a, c) => a + g[c], 0);
  const candidates = [...new Set(diffs.map((c) => groups.findIndex((g) => g.includes(c))))]
    .filter((gi) => groups[gi].length > 1)
    .sort((a, b) => groups[b].length - groups[a].length);
  let fallback: [number, number[], number[]] | null = null;
  for (const gi of candidates) {
    const g = groups[gi];
    const seeds = rng.shuffle(g.filter((c) => diffs.includes(c)));
    for (const seed of seeds) {
      for (let t = 0; t < 6; t++) {
        const split = splitGroup(g, seed, rng);
        if (!split) break;
        const [p1, p2] = split;
        if (sum(p1, solution) === sum(p1, alt)) continue;
        if (p1.length > 1 && p2.length > 1) return [gi, p1, p2];
        fallback ??= [gi, p1, p2];
      }
    }
  }
  return fallback;
}

/**
 * Killer generátor: plné řešení → souvislé klece → součty → ověření jednoznačnosti.
 * Pokud má hádanka víc řešení, rozdělí se klec obsahující buňku, ve které se řešení liší.
 * Pokud je příliš těžká nebo pracná (dlouhé řady vylučování), přidají se zadaná čísla.
 */
export function generateKiller(difficulty: Difficulty, opts: GenerateOptions = {}): Puzzle | null {
  const rng = createRng(opts.seed);
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const deadline = now() + (opts.timeBudgetMs ?? 2500);
  const profile = KILLER_PROFILES[difficulty];
  const [minCost, maxCost] = costRange('killer', difficulty);
  const costOf = (r: LogicResult): number =>
    r.solved ? hardestCost({ maxTier: Math.max(1, r.maxTier), hardest: r.hardest ?? 'hidden-single', score: 0 }) : Infinity;
  let attempt = 0;

  do {
    attempt++;
    opts.onAttempt?.(attempt);
    const solution = randomSolution(rng);
    let groups = partitionCages(solution, rng, profile);
    const givens = new Uint8Array(81);
    const [lo, hi] = profile.givens;
    for (const c of rng.shuffle([...Array(81).keys()]).slice(0, lo + rng.int(hi - lo + 1))) givens[c] = solution[c];
    let unique = false;

    for (let fix = 0; fix < 40 && now() < deadline; fix++) {
      const cages = toCages(groups, solution);
      // Logická redukce (techniky do úrovně 2) zúží kandidáty; pokud rovnou vyřeší, je hádanka jednoznačná.
      const red = logicSolve(givens, cages, { maxTier: 2 });
      if (red.solved) {
        unique = true;
        break;
      }
      const r = searchSolutions(red.state.grid, { cages, limit: 2, maxNodes: 60_000, allowed: red.state.cand });
      if (r.aborted || r.count === 0) {
        opts.debug?.(r.aborted ? `aborted@${fix}` : 'zero');
        break;
      }
      if (r.count === 1) {
        opts.debug?.(`unique@${fix}`);
        unique = true;
        break;
      }
      // Alternativní řešení (to, které se liší od skutečného) – úprava ho musí vyloučit.
      const alt = r.solutions.find((x) => x.some((v, i) => v !== solution[i]))!;
      const diffs: number[] = [];
      for (let i = 0; i < 81; i++) if (alt[i] !== solution[i]) diffs.push(i);
      const split = findBreakingSplit(groups, diffs, solution, alt, rng);
      if (split) {
        const [gi, p1, p2] = split;
        groups = [...groups.slice(0, gi), p1, p2, ...groups.slice(gi + 1)];
      } else if (profile.maxGivens > 0 && givens.filter((v) => v).length < profile.maxGivens) {
        const cell = rng.pick(diffs);
        givens[cell] = solution[cell];
      } else break;
    }
    if (!unique) {
      opts.debug?.('not-unique');
      continue;
    }

    let cages = toCages(groups, solution);
    let res = logicSolve(givens, cages, { maxTier: 5 });
    let cost = costOf(res);
    // Příliš těžké → rozdělit největší klec v místě, kde logika uvízla (rozdělení zachová
    // jednoznačnost, protože jen přidává informaci); u snadných úrovní případně přidat zadané číslo.
    for (let fix = 0; cost > maxCost && fix < 16 && now() < deadline; fix++) {
      const stuck = logicSolve(givens, cages, { maxCost }).state;
      const empty: number[] = [];
      for (let i = 0; i < 81; i++) if (!stuck.grid[i] && !givens[i]) empty.push(i);
      if (!empty.length) break;
      const big = groups
        .map((g, gi) => ({ gi, g }))
        .filter(({ g }) => g.length > 2 && g.some((c) => empty.includes(c)))
        .sort((a, b) => b.g.length - a.g.length);
      const givenCount = givens.filter((v) => v).length;
      if (big.length && (givenCount >= profile.maxGivens || rng.next() < 0.6)) {
        const top = big.filter((x) => x.g.length === big[0].g.length);
        const { gi, g } = rng.pick(top);
        const seed = rng.pick(g.filter((c) => empty.includes(c)));
        const split = splitGroup(g, seed, rng);
        if (!split) break;
        groups = [...groups.slice(0, gi), split[0], split[1], ...groups.slice(gi + 1)];
        cages = toCages(groups, solution);
      } else if (givenCount < profile.maxGivens) {
        const c = rng.pick(empty);
        givens[c] = solution[c];
      } else break;
      res = logicSolve(givens, cages, { maxTier: 5 });
      cost = costOf(res);
    }
    // Příliš pracné → prozradit číslo, které se jinak najde až po nejdelší řadě vylučování.
    for (
      let n = givens.filter((v) => v).length;
      cost <= maxCost && res.longestRun > profile.maxRun && n < profile.maxGivens && now() < deadline;
      n++
    ) {
      givens[res.bottleneck] = solution[res.bottleneck];
      res = logicSolve(givens, cages, { maxTier: 5 });
      cost = costOf(res);
    }
    if (res.longestRun > profile.maxRun) {
      opts.debug?.(`run-${res.longestRun}`);
      continue;
    }
    if (cost < minCost || cost > maxCost) {
      opts.debug?.(`cost-${cost}`);
      continue;
    }

    const givenStr = gridToString(givens);
    return {
      id: puzzleId(givenStr, cages),
      kind: 'killer',
      difficulty,
      givens: givenStr,
      solution: gridToString(solution),
      cages,
      rating: { maxTier: res.solved ? Math.max(1, res.maxTier) : 6, hardest: res.solved ? (res.hardest ?? 'hidden-single') : 'guess', score: res.score + (res.solved ? 0 : 1000) },
      source: 'generated',
      seed: rng.seed,
    };
  } while (now() < deadline);
  return null;
}
