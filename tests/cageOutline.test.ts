import { describe, expect, it } from 'vitest';
import { fromBankEntry, type PuzzleBank } from '../src/engine/bank';
import bankJson from '../src/data/bank.json';
import { cageOutline, type Rect, type Segment } from '../src/ui/cageOutline';

/** Rozložení buněk jako na desce: buňka 30 px, mezera 1 px, mezi bloky 2 px, okraj 2 px. */
function layout(): Rect[] {
  const pos = (k: number) => 2 + k * 30 + k * 1 + Math.floor(k / 3) * 1;
  const rects: Rect[] = [];
  for (let i = 0; i < 81; i++) {
    const x = pos(i % 9);
    const y = pos(Math.floor(i / 9));
    rects.push({ x0: x, y0: y, x1: x + 30, y1: y + 30 });
  }
  return rects;
}

const key = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;

/** Každý konec úsečky musí navazovat právě na jeden další konec téže klece → uzavřené obrysy. */
function assertClosed(segs: Segment[]) {
  const ends = new Map<string, number>();
  for (const s of segs) {
    for (const k of [`${s.cage}:${key(s.x1, s.y1)}`, `${s.cage}:${key(s.x2, s.y2)}`]) {
      ends.set(k, (ends.get(k) ?? 0) + 1);
    }
  }
  const open = [...ends].filter(([, n]) => n !== 2);
  expect(open).toEqual([]);
}

describe('obrysy klecí', () => {
  const rects = layout();

  it('jedna buňka = čtverec ze 4 úseček', () => {
    const cageOf = new Int16Array(81).map((_, i) => i);
    const segs = cageOutline(cageOf, rects, 2).filter((s) => s.cage === 0);
    expect(segs).toHaveLength(4);
    assertClosed(segs);
  });

  it('tvar L: vydutý roh se uzavře a rovné strany se slijí', () => {
    // klec 0 = buňky 0, 9, 10 (L), ostatní samostatně
    const cageOf = new Int16Array(81).map((_, i) => i + 1);
    for (const i of [0, 9, 10]) cageOf[i] = 0;
    const segs = cageOutline(cageOf, rects, 2).filter((s) => s.cage === 0);
    expect(segs).toHaveLength(6); // L má 6 stran
    assertClosed(segs);
  });

  it('všechny killer hádanky z banky mají uzavřené obrysy', () => {
    const bank = bankJson as unknown as PuzzleBank;
    for (const [difficulty, entries] of Object.entries(bank.killer ?? {})) {
      for (const e of entries ?? []) {
        const p = fromBankEntry(e, 'killer', difficulty as never);
        const cageOf = new Int16Array(81).fill(-1);
        p.cages!.forEach((c, k) => c.cells.forEach((i) => (cageOf[i] = k)));
        assertClosed(cageOutline(cageOf, rects, 2.4));
      }
    }
  });
});
