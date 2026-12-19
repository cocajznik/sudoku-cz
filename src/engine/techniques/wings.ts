import { IS_PEER, POPCOUNT, cellName, digitList, lowestDigit } from '../grid';
import type { Step } from '../types';
import { collectEliminations, makeStep, type Accept, type LogicState } from './state';

function seesAll(cell: number, others: number[]): boolean {
  return others.every((o) => o !== cell && IS_PEER[cell][o]);
}

/** XY-Wing: pivot {x,y}, křídla {x,z} a {y,z} → z nemůže být v buňkách, které vidí obě křídla. */
export function xyWing(s: LogicState, accept?: Accept): Step | null {
  for (let pivot = 0; pivot < 81; pivot++) {
    const pm = s.cand[pivot];
    if (s.grid[pivot] || POPCOUNT[pm] !== 2) continue;
    const wings: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (i === pivot || s.grid[i] || !IS_PEER[pivot][i]) continue;
      const m = s.cand[i];
      if (POPCOUNT[m] === 2 && POPCOUNT[m & pm] === 1) wings.push(i);
    }
    for (let a = 0; a < wings.length; a++) {
      for (let b = a + 1; b < wings.length; b++) {
        const w1 = wings[a];
        const w2 = wings[b];
        const m1 = s.cand[w1];
        const m2 = s.cand[w2];
        const x = m1 & pm;
        const y = m2 & pm;
        if (x === y) continue;
        const z1 = m1 & ~pm;
        const z2 = m2 & ~pm;
        if (z1 !== z2 || POPCOUNT[z1] !== 1) continue;
        const targets: number[] = [];
        for (let i = 0; i < 81; i++) if (i !== pivot && seesAll(i, [w1, w2])) targets.push(i);
        const elims = collectEliminations(s, targets, z1);
        if (elims.length) {
          const z = lowestDigit(z1);
          const step = makeStep(
            'xy-wing',
            `XY-Wing: střed ${cellName(pivot)} {${digitList(pm)}} a křídla ${cellName(w1)} {${digitList(m1)}}, ` +
              `${cellName(w2)} {${digitList(m2)}}. Jedno z křídel musí obsahovat ${z}, ` +
              `takže ${z} nemůže být v buňkách, které vidí obě křídla.`,
            [pivot, w1, w2],
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
  }
  return null;
}

/** XYZ-Wing: pivot {x,y,z}, křídla {x,z} a {y,z} → z nemůže být v buňkách, které vidí všechny tři. */
export function xyzWing(s: LogicState, accept?: Accept): Step | null {
  for (let pivot = 0; pivot < 81; pivot++) {
    const pm = s.cand[pivot];
    if (s.grid[pivot] || POPCOUNT[pm] !== 3) continue;
    const wings: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (i === pivot || s.grid[i] || !IS_PEER[pivot][i]) continue;
      const m = s.cand[i];
      if (POPCOUNT[m] === 2 && (m & pm) === m) wings.push(i);
    }
    for (let a = 0; a < wings.length; a++) {
      for (let b = a + 1; b < wings.length; b++) {
        const w1 = wings[a];
        const w2 = wings[b];
        const m1 = s.cand[w1];
        const m2 = s.cand[w2];
        if (m1 === m2 || (m1 | m2) !== pm) continue;
        const z = m1 & m2;
        if (POPCOUNT[z] !== 1) continue;
        const targets: number[] = [];
        for (let i = 0; i < 81; i++) if (seesAll(i, [pivot, w1, w2])) targets.push(i);
        const elims = collectEliminations(s, targets, z);
        if (elims.length) {
          const step = makeStep(
            'xyz-wing',
            `XYZ-Wing: střed ${cellName(pivot)} {${digitList(pm)}} a křídla ${cellName(w1)}, ${cellName(w2)}. ` +
              `Číslice ${lowestDigit(z)} musí být v jedné z těchto tří buněk, ` +
              `takže ji nelze vepsat do buněk, které vidí všechny tři.`,
            [pivot, w1, w2],
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
  }
  return null;
}
