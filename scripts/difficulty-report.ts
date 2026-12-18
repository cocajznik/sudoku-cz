/**
 * Přehled obtížností: pro každou úroveň vygeneruje N hádanek a vypíše, co skutečně vyžadují.
 * Spuštění: npx tsx scripts/difficulty-report.ts [N]
 */
import { generateClassic } from '../src/engine/generator';
import { generateKiller } from '../src/engine/killerGenerator';
import { logicSolve } from '../src/engine/rating';
import { techniqueName } from '../src/engine/techniques';
import { CLASSIC_DIFFICULTIES, KILLER_DIFFICULTIES, type GameKind, type Difficulty } from '../src/engine/types';
import { parseGrid } from '../src/engine/grid';

const N = Number(process.argv[2] ?? 12);

function report(kind: GameKind, d: Difficulty) {
  const gen = kind === 'killer' ? generateKiller : generateClassic;
  const hardest: Record<string, number> = {};
  let givens = 0;
  let score = 0;
  let steps = 0;
  let cages = 0;
  let cageCells = 0;
  let ok = 0;
  let ms = 0;
  for (let k = 0; k < N; k++) {
    const t0 = performance.now();
    const p = gen(d, { seed: 1000 + k * 7919, timeBudgetMs: 6000 });
    ms += performance.now() - t0;
    if (!p) continue;
    ok++;
    const g = parseGrid(p.givens);
    givens += g.filter((v) => v).length;
    const r = logicSolve(g, p.cages);
    score += p.rating.score;
    steps += r.stepCount;
    const name = p.rating.hardest === 'guess' ? 'zkoušení' : techniqueName(p.rating.hardest);
    hardest[name] = (hardest[name] ?? 0) + 1;
    if (p.cages) {
      cages += p.cages.length;
      cageCells += p.cages.reduce((a, c) => a + c.cells.length, 0);
    }
  }
  const avg = (x: number) => (ok ? (x / ok).toFixed(1) : '-');
  const cageInfo = kind === 'killer' ? ` klecí ${avg(cages)} (Ø ${(cageCells / Math.max(1, cages)).toFixed(2)} b.)` : '';
  console.log(
    `${kind.padEnd(7)} ${d.padEnd(9)} ok ${ok}/${N}  zadaných ${avg(givens)}${cageInfo}  skóre ${avg(score)}  ` +
      `${(ms / N).toFixed(0)} ms\n          nejtěžší: ${Object.entries(hardest)
        .sort((a, b) => b[1] - a[1])
        .map(([n, c]) => `${n} ${c}×`)
        .join(', ')}`,
  );
}

for (const d of CLASSIC_DIFFICULTIES) report('classic', d);
for (const d of KILLER_DIFFICULTIES) report('killer', d);
