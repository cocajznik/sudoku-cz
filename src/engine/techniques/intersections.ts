import { BOX_OF, COL_OF, ROW_OF, UNITS, bit, unitName } from '../grid';
import type { Step } from '../types';
import { collectEliminations, makeStep, type Accept, type LogicState } from './state';

function positions(s: LogicState, unit: number[], d: number): number[] {
  const b = bit(d);
  return unit.filter((i) => !s.grid[i] && s.cand[i] & b);
}

/** Pointing: číslice v bloku leží jen v jednom řádku/sloupci → vyloučit ji ze zbytku řádku/sloupce. */
export function pointing(s: LogicState, accept?: Accept): Step | null {
  for (let bx = 0; bx < 9; bx++) {
    const box = UNITS[18 + bx];
    for (let d = 1; d <= 9; d++) {
      const pos = positions(s, box, d);
      if (pos.length < 2) continue;
      for (const [lineOf, base] of [
        [ROW_OF, 0],
        [COL_OF, 9],
      ] as const) {
        const line = lineOf[pos[0]];
        if (!pos.every((i) => lineOf[i] === line)) continue;
        const u = base + line;
        const others = UNITS[u].filter((i) => BOX_OF[i] !== bx);
        const elims = collectEliminations(s, others, bit(d));
        if (elims.length) {
          const step = makeStep(
            'pointing',
            `V ${unitName(18 + bx)} může být číslice ${d} jen v ${unitName(u)}. ` +
              `Proto ji lze vyloučit z ostatních buněk v ${unitName(u)} mimo tento blok.`,
            pos,
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
  }
  return null;
}

/** Box-line: číslice v řádku/sloupci leží jen v jednom bloku → vyloučit ji ze zbytku bloku. */
export function boxLine(s: LogicState, accept?: Accept): Step | null {
  for (let u = 0; u < 18; u++) {
    const line = UNITS[u];
    for (let d = 1; d <= 9; d++) {
      const pos = positions(s, line, d);
      if (pos.length < 2) continue;
      const bx = BOX_OF[pos[0]];
      if (!pos.every((i) => BOX_OF[i] === bx)) continue;
      const others = UNITS[18 + bx].filter((i) => !line.includes(i));
      const elims = collectEliminations(s, others, bit(d));
      if (elims.length) {
        const step = makeStep(
          'box-line',
          `V ${unitName(u)} může být číslice ${d} jen uvnitř ${unitName(18 + bx)}. ` +
            `Proto ji lze vyloučit z ostatních buněk tohoto bloku.`,
          pos,
          elims,
        );
        if (!accept || accept(step)) return step;
      }
    }
  }
  return null;
}
