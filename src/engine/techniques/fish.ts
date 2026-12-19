import { POPCOUNT, UNITS, bit } from '../grid';
import type { Step, TechniqueId } from '../types';
import { collectEliminations, kCombinations, makeStep, type Accept, type LogicState } from './state';

const IDS: Record<2 | 3 | 4, TechniqueId> = { 2: 'x-wing', 3: 'swordfish', 4: 'jellyfish' };
const NAMES: Record<2 | 3 | 4, string> = { 2: 'X-Wing', 3: 'Swordfish', 4: 'Jellyfish' };

/** X-Wing (n=2), Swordfish (n=3), Jellyfish (n=4). */
export function fish(n: 2 | 3 | 4) {
  return (s: LogicState, accept?: Accept): Step | null => {
    for (let d = 1; d <= 9; d++) {
      const b = bit(d);
      for (const rowsBase of [true, false]) {
        // base lines = řádky (cover = sloupce) nebo naopak
        const baseMasks: number[] = [];
        const bases: number[] = [];
        for (let line = 0; line < 9; line++) {
          const unit = UNITS[(rowsBase ? 0 : 9) + line];
          let m = 0;
          unit.forEach((i, k) => {
            if (!s.grid[i] && s.cand[i] & b) m |= 1 << k;
          });
          baseMasks[line] = m;
          const c = POPCOUNT[m];
          if (c >= 2 && c <= n) bases.push(line);
        }
        for (const combo of kCombinations(bases, n)) {
          let cover = 0;
          for (const l of combo) cover |= baseMasks[l];
          if (POPCOUNT[cover] !== n) continue;
          const coverLines: number[] = [];
          for (let k = 0; k < 9; k++) if (cover & (1 << k)) coverLines.push(k);
          const targets: number[] = [];
          for (const cl of coverLines) {
            for (const i of UNITS[(rowsBase ? 9 : 0) + cl]) {
              const baseLine = rowsBase ? Math.floor(i / 9) : i % 9;
              if (!combo.includes(baseLine)) targets.push(i);
            }
          }
          const elims = collectEliminations(s, targets, b);
          if (!elims.length) continue;
          const focus: number[] = [];
          for (const l of combo) for (const i of UNITS[(rowsBase ? 0 : 9) + l]) if (!s.grid[i] && s.cand[i] & b) focus.push(i);
          const baseWord = rowsBase ? 'řádcích' : 'sloupcích';
          const coverWord = rowsBase ? 'sloupcích' : 'řádcích';
          const step = makeStep(
            IDS[n],
            `${NAMES[n]} na číslici ${d}: v ${baseWord} ${combo.map((x) => x + 1).join(', ')} může být ${d} jen v ${coverWord} ` +
              `${coverLines.map((x) => x + 1).join(', ')}. Proto ji lze vyloučit z ostatních buněk těchto ${rowsBase ? 'sloupců' : 'řádků'}.`,
            focus,
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
    return null;
  };
}
