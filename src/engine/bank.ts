import { puzzleId } from './grid';
import type { Rng } from './rng';
import { transformClassic, transformKiller } from './transform';
import type { Cage, Difficulty, GameKind, Puzzle, PuzzleRating } from './types';

/** Kompaktní záznam v předgenerované bance. */
export interface BankEntry {
  g: string; // givens
  s: string; // solution
  c?: [number[], number][]; // klece: [buňky, součet]
  r: PuzzleRating;
}

export type PuzzleBank = Partial<Record<GameKind, Partial<Record<Difficulty, BankEntry[]>>>>;

export function toBankEntry(p: Puzzle): BankEntry {
  const e: BankEntry = { g: p.givens, s: p.solution, r: p.rating };
  if (p.cages) e.c = p.cages.map((c) => [c.cells, c.sum]);
  return e;
}

export function fromBankEntry(e: BankEntry, kind: GameKind, difficulty: Difficulty): Puzzle {
  const cages: Cage[] | undefined = e.c?.map(([cells, sum]) => ({ cells, sum }));
  return {
    id: puzzleId(e.g, cages),
    kind,
    difficulty,
    givens: e.g,
    solution: e.s,
    cages,
    rating: e.r,
    source: 'bank',
  };
}

export function hasBank(bank: PuzzleBank, kind: GameKind, d: Difficulty): boolean {
  return (bank[kind]?.[d]?.length ?? 0) > 0;
}

/** Náhodná hádanka z banky, navíc náhodně transformovaná (vypadá pokaždé jinak). */
export function pickFromBank(bank: PuzzleBank, kind: GameKind, d: Difficulty, rng: Rng): Puzzle | null {
  const list = bank[kind]?.[d];
  if (!list?.length) return null;
  const p = fromBankEntry(rng.pick(list), kind, d);
  return kind === 'killer' ? transformKiller(p, rng) : transformClassic(p, rng);
}
