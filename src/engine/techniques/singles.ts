import { POPCOUNT, UNITS, bit, cellName, lowestDigit, unitName } from '../grid';
import type { Step } from '../types';
import { makeStep, type LogicState } from './state';

/** Bloky jako první – tak je hledá i člověk. */
const UNIT_ORDER = [...Array(9).keys()].map((k) => 18 + k).concat([...Array(18).keys()]);

export function hiddenSingle(s: LogicState): Step | null {
  for (const u of UNIT_ORDER) {
    const unit = UNITS[u];
    let placed = 0;
    for (const i of unit) if (s.grid[i]) placed |= bit(s.grid[i]);
    for (let d = 1; d <= 9; d++) {
      const b = bit(d);
      if (placed & b) continue;
      let pos = -1;
      let n = 0;
      for (const i of unit) {
        if (!s.grid[i] && s.cand[i] & b) {
          pos = i;
          if (++n > 1) break;
        }
      }
      if (n === 1) {
        return makeStep(
          'hidden-single',
          `V ${unitName(u)} může být číslice ${d} jen v buňce ${cellName(pos)}.`,
          unit,
          [],
          [{ cell: pos, digit: d }],
        );
      }
    }
  }
  return null;
}

export function nakedSingle(s: LogicState): Step | null {
  for (let i = 0; i < 81; i++) {
    if (s.grid[i] || POPCOUNT[s.cand[i]] !== 1) continue;
    const d = lowestDigit(s.cand[i]);
    return makeStep(
      'naked-single',
      `Do buňky ${cellName(i)} lze vepsat jen číslici ${d} – ostatní číslice jsou už vyloučené.`,
      [i, ...s.peers[i].filter((p) => s.grid[p])],
      [],
      [{ cell: i, digit: d }],
    );
  }
  return null;
}
