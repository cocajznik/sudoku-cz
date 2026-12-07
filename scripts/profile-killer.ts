/** Profilování částí killer generátoru. npx tsx scripts/profile-killer.ts expert 10 */
import { KILLER_PROFILES, partitionCages } from '../src/engine/killerGenerator';
import { logicSolve } from '../src/engine/rating';
import { createRng } from '../src/engine/rng';
import { randomSolution, searchSolutions } from '../src/engine/solver';
import type { Difficulty } from '../src/engine/types';

const d = (process.argv[2] ?? 'expert') as Difficulty;
const N = Number(process.argv[3] ?? 10);
const rng = createRng(42);
for (let k = 0; k < N; k++) {
  const sol = randomSolution(rng);
  const groups = partitionCages(sol, rng, KILLER_PROFILES[d]);
  const cages = groups.map((g) => ({ cells: g.sort((a, b) => a - b), sum: g.reduce((a, c) => a + sol[c], 0) }));
  let t = performance.now();
  const r = searchSolutions(new Uint8Array(81), { cages, limit: 2, maxNodes: 150_000 });
  const ts = performance.now() - t;
  for (const tier of [1, 2]) {
    t = performance.now();
    const red = logicSolve(new Uint8Array(81), cages, { maxTier: tier }).state;
    const tr = performance.now() - t;
    const r2 = searchSolutions(red.grid, { cages, limit: 2, maxNodes: 150_000, allowed: red.cand });
    console.log(`   tier${tier} reduce ${tr.toFixed(0)}ms + search ${(performance.now() - t - tr).toFixed(0)}ms nodes ${r2.nodes} count ${r2.count}`);
  }
  t = performance.now();
  const l = logicSolve(new Uint8Array(81), cages);
  const tl = performance.now() - t;
  console.log(
    `cages ${cages.length} search ${ts.toFixed(0)}ms nodes ${r.nodes} count ${r.count} aborted ${r.aborted} | logic ${tl.toFixed(0)}ms solved ${l.solved} steps ${l.stepCount} tier ${l.maxTier}`,
  );
}
