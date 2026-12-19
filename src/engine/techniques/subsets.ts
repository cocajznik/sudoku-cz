import { ALL, POPCOUNT, UNITS, bit, cellName, digitList, unitName } from '../grid';
import type { Step, TechniqueId } from '../types';
import { collectEliminations, kCombinations, makeStep, type Accept, type LogicState } from './state';

const NAMES = { 2: 'dvojice', 3: 'trojice', 4: 'čtveřice' } as const;
const NAKED_IDS: Record<2 | 3 | 4, TechniqueId> = { 2: 'naked-pair', 3: 'naked-triple', 4: 'naked-quad' };
const HIDDEN_IDS: Record<2 | 3 | 4, TechniqueId> = { 2: 'hidden-pair', 3: 'hidden-triple', 4: 'hidden-quad' };

export function nakedSubset(n: 2 | 3 | 4) {
  return (s: LogicState, accept?: Accept): Step | null => {
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u];
      const empties = unit.filter((i) => !s.grid[i]);
      if (empties.length <= n) continue;
      const pool = empties.filter((i) => POPCOUNT[s.cand[i]] >= 2 && POPCOUNT[s.cand[i]] <= n);
      for (const combo of kCombinations(pool, n)) {
        let union = 0;
        for (const i of combo) union |= s.cand[i];
        if (POPCOUNT[union] !== n) continue;
        const others = empties.filter((i) => !combo.includes(i));
        const elims = collectEliminations(s, others, union);
        if (elims.length) {
          const step = makeStep(
            NAKED_IDS[n],
            `Nahá ${NAMES[n]}: buňky ${combo.map(cellName).join(', ')} v ${unitName(u)} obsahují jen číslice ${digitList(union)}. ` +
              `Tyto číslice proto nemohou být jinde v ${unitName(u)}.`,
            combo,
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
    return null;
  };
}

export function hiddenSubset(n: 2 | 3 | 4) {
  return (s: LogicState, accept?: Accept): Step | null => {
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u];
      let placed = 0;
      for (const i of unit) if (s.grid[i]) placed |= bit(s.grid[i]);
      const free = ALL & ~placed;
      if (POPCOUNT[free] <= n) continue;
      const posOf: number[] = [];
      const digits: number[] = [];
      for (let d = 1; d <= 9; d++) {
        if (!(free & bit(d))) continue;
        let pm = 0;
        unit.forEach((i, k) => {
          if (!s.grid[i] && s.cand[i] & bit(d)) pm |= 1 << k;
        });
        posOf[d] = pm;
        const c = POPCOUNT[pm];
        if (c >= 2 && c <= n) digits.push(d);
      }
      for (const combo of kCombinations(digits, n)) {
        let pos = 0;
        let dm = 0;
        for (const d of combo) {
          pos |= posOf[d];
          dm |= bit(d);
        }
        if (POPCOUNT[pos] !== n) continue;
        const cells = unit.filter((_, k) => pos & (1 << k));
        const elims = collectEliminations(s, cells, ALL & ~dm);
        if (elims.length) {
          const step = makeStep(
            HIDDEN_IDS[n],
            `Skrytá ${NAMES[n]}: číslice ${digitList(dm)} mohou být v ${unitName(u)} jen v buňkách ${cells.map(cellName).join(', ')}. ` +
              `Ostatní kandidáty z těchto buněk lze vyloučit.`,
            cells,
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
    return null;
  };
}
