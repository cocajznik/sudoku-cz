import type { Difficulty, GameKind } from '../engine/types';
import type { CompletedRecord } from '../storage/schema';

export interface StatLine {
  count: number;
  bestMs: number | null;
  avgMs: number | null;
  /** Nejlepší čas bez nápověd a chyb (čisté vyřešení). */
  bestCleanMs: number | null;
}

export type StatsTable = Record<string, StatLine>;

export const statKey = (kind: GameKind, d: Difficulty): string => `${kind}:${d}`;

export function computeStats(records: CompletedRecord[]): StatsTable {
  const out: StatsTable = {};
  const sums: Record<string, number> = {};
  for (const r of records) {
    const k = statKey(r.kind, r.difficulty);
    const line = (out[k] ??= { count: 0, bestMs: null, avgMs: null, bestCleanMs: null });
    line.count++;
    sums[k] = (sums[k] ?? 0) + r.timeMs;
    if (line.bestMs === null || r.timeMs < line.bestMs) line.bestMs = r.timeMs;
    if (r.hintsUsed === 0 && r.mistakes === 0 && (line.bestCleanMs === null || r.timeMs < line.bestCleanMs))
      line.bestCleanMs = r.timeMs;
  }
  for (const k of Object.keys(out)) out[k].avgMs = Math.round(sums[k] / out[k].count);
  return out;
}
