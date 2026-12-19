import { IS_PEER, UNITS, bit } from '../grid';
import type { Step } from '../types';
import { collectEliminations, makeStep, type Accept, type LogicState } from './state';

/**
 * Jednoduché barvení: pro jednu číslici spojí buňky přes silné vazby (jednotka se dvěma pozicemi)
 * a obarví je dvěma barvami. Pravidlo 2: dvě buňky stejné barvy se vidí → celá barva je nepravdivá.
 * Pravidlo 4: buňka mimo řetězec vidí obě barvy → číslici v ní lze vyloučit.
 */
export function simpleColoring(s: LogicState, accept?: Accept): Step | null {
  for (let d = 1; d <= 9; d++) {
    const b = bit(d);
    const adj = new Map<number, number[]>();
    for (const unit of UNITS) {
      const pos = unit.filter((i) => !s.grid[i] && s.cand[i] & b);
      if (pos.length !== 2) continue;
      const [a, c] = pos;
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(c)) adj.set(c, []);
      adj.get(a)!.push(c);
      adj.get(c)!.push(a);
    }
    const color = new Map<number, number>();
    for (const start of adj.keys()) {
      if (color.has(start)) continue;
      const comp: number[] = [];
      color.set(start, 0);
      const stack = [start];
      while (stack.length) {
        const x = stack.pop()!;
        comp.push(x);
        for (const y of adj.get(x)!) {
          if (!color.has(y)) {
            color.set(y, 1 - color.get(x)!);
            stack.push(y);
          }
        }
      }
      if (comp.length < 4) continue;
      const groups = [comp.filter((x) => color.get(x) === 0), comp.filter((x) => color.get(x) === 1)];
      // Pravidlo 2
      for (let g = 0; g < 2; g++) {
        const grp = groups[g];
        let clash = false;
        for (let i = 0; i < grp.length && !clash; i++)
          for (let j = i + 1; j < grp.length; j++)
            if (IS_PEER[grp[i]][grp[j]]) {
              clash = true;
              break;
            }
        if (clash) {
          const elims = collectEliminations(s, grp, b);
          if (elims.length) {
            const step = makeStep(
              'simple-coloring',
              `Barvení číslice ${d}: dvě buňky stejné barvy se navzájem vidí, takže tato barva nemůže být pravdivá. ` +
                `Číslici ${d} lze vyloučit ze všech buněk této barvy.`,
              comp,
              elims,
            );
            if (!accept || accept(step)) return step;
          }
        }
      }
      // Pravidlo 4
      const targets: number[] = [];
      for (let i = 0; i < 81; i++) {
        if (s.grid[i] || !(s.cand[i] & b) || color.has(i)) continue;
        if (groups[0].some((x) => IS_PEER[i][x]) && groups[1].some((x) => IS_PEER[i][x])) targets.push(i);
      }
      const elims = collectEliminations(s, targets, b);
      if (elims.length) {
        const step = makeStep(
          'simple-coloring',
          `Barvení číslice ${d}: řetězec silných vazeb má dvě barvy a jedna z nich je pravdivá. ` +
            `Buňky, které vidí obě barvy, nemohou obsahovat ${d}.`,
          comp,
          elims,
        );
        if (!accept || accept(step)) return step;
      }
    }
  }
  return null;
}
