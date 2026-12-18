/**
 * Vygeneruje záložní banku hádanek pro nejtěžší úrovně (src/data/bank.json).
 * Použije se, když generátor na pomalém zařízení nestihne časový limit.
 * Spuštění: npm run gen:bank
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toBankEntry, type PuzzleBank } from '../src/engine/bank';
import { generateClassic } from '../src/engine/generator';
import { generateKiller } from '../src/engine/killerGenerator';
import type { Difficulty, GameKind } from '../src/engine/types';

const PLAN: [GameKind, Difficulty, number][] = [
  ['classic', 'hard', 10],
  ['classic', 'expert', 30],
  ['classic', 'diabolic', 30],
  ['killer', 'medium', 20],
  ['killer', 'hard', 40],
  ['killer', 'expert', 80],
];

const bank: PuzzleBank = {};
let seed = 500_000;
for (const [kind, d, n] of PLAN) {
  const list = ((bank[kind] ??= {})[d] ??= []);
  const seen = new Set<string>();
  const t = performance.now();
  while (list.length < n) {
    const gen = kind === 'classic' ? generateClassic : generateKiller;
    const p = gen(d, { seed: seed++, timeBudgetMs: 30_000 });
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    list.push(toBankEntry(p));
  }
  console.log(`${kind}/${d}: ${n} hádanek za ${((performance.now() - t) / 1000).toFixed(1)} s`);
}

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/bank.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(bank));
console.log('Zapsáno:', out);
