/**
 * Měření rychlosti a rozložení obtížnosti generátorů.
 * Spuštění: npx tsx scripts/bench.ts classic 10   |   npx tsx scripts/bench.ts killer 10
 */
import { generateClassic } from '../src/engine/generator';
import { generateKiller } from '../src/engine/killerGenerator';
import type { Difficulty } from '../src/engine/types';

const kind = process.argv[2] ?? 'classic';
const N = Number(process.argv[3] ?? 5);
const only = process.argv[4] as Difficulty | undefined;
const all: Difficulty[] =
  kind === 'classic' ? ['easy', 'medium', 'hard', 'expert', 'diabolic'] : ['easy', 'medium', 'hard', 'expert'];
const diffs = only ? [only] : all;

for (const d of diffs) {
  const times: number[] = [];
  let fails = 0;
  const info: string[] = [];
  for (let k = 0; k < N; k++) {
    let attempts = 0;
    const t = performance.now();
    const gen = kind === 'classic' ? generateClassic : generateKiller;
    const dbg: Record<string, number> = {};
    const p = gen(d, {
      seed: 1000 + k,
      timeBudgetMs: 3000,
      onAttempt: (a) => (attempts = a),
      debug: (m) => (dbg[m] = (dbg[m] ?? 0) + 1),
    });
    if (process.env.DEBUG) console.log('   ', JSON.stringify(dbg));
    times.push(performance.now() - t);
    if (!p) fails++;
    else
      info.push(
        `${p.rating.maxTier}/${p.rating.hardest}/${p.givens.replace(/0/g, '').length}g` +
          `${p.cages ? '/' + p.cages.length + 'c' : ''}/a${attempts}`,
      );
  }
  const avg = times.reduce((a, b) => a + b, 0) / N;
  console.log(`${d}: avg ${avg.toFixed(0)} ms, max ${Math.max(...times).toFixed(0)} ms, fails ${fails}\n   ${info.join(' ')}`);
}
