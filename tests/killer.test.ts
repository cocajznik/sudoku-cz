import { describe, expect, it } from 'vitest';
import { bit } from '../src/engine/grid';
import { cageAllowedMask, combinations, restrictSum } from '../src/engine/killer';

describe('kombinace součtů', () => {
  it('3 buňky se součtem 15 mají 8 kombinací', () => {
    const r = combinations(3, 15);
    expect(r.map((c) => c.digits.join(''))).toEqual(['159', '168', '249', '258', '267', '348', '357', '456']);
    expect(r.every((c) => c.possible)).toBe(true);
  });

  it('jednoznačné součty', () => {
    expect(combinations(2, 3).map((c) => c.digits)).toEqual([[1, 2]]);
    expect(combinations(2, 17).map((c) => c.digits)).toEqual([[8, 9]]);
    expect(combinations(9, 45).map((c) => c.digits)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    expect(combinations(2, 1)).toEqual([]);
  });

  it('vyloučená a povinná čísla označí kombinace jako nemožné', () => {
    const r = combinations(3, 15, { exclude: bit(9), include: bit(5) });
    const possible = r.filter((c) => c.possible).map((c) => c.digits.join(''));
    expect(possible).toEqual(['258', '357', '456']);
  });

  it('cageAllowedMask zohlední už vložená čísla', () => {
    // klec 3 buňky / 6 = {1,2,3}; vložená 1 → zbývají 2 buňky se součtem 5 bez 1 → {2,3}
    expect(cageAllowedMask(2, 5, bit(1))).toBe(bit(2) | bit(3));
    expect(cageAllowedMask(1, 10, 0)).toBe(0);
  });
});

describe('restrictSum', () => {
  it('omezí kandidáty dvojice se součtem 4 na {1,3}', () => {
    const cand = new Uint16Array(81).fill(0x1ff);
    const r = restrictSum([0, 1], 4, cand, () => true)!;
    expect(r[0]).toBe(bit(1) | bit(3));
    expect(r[1]).toBe(bit(1) | bit(3));
  });

  it('bez povinné různosti dovolí 2+2', () => {
    const cand = new Uint16Array(81).fill(0x1ff);
    const r = restrictSum([0, 80], 4, cand, () => false)!;
    expect(r[0] & bit(2)).toBeTruthy();
  });

  it('vrátí null, pokud součet nelze složit', () => {
    const cand = new Uint16Array(81).fill(bit(1) | bit(2));
    expect(restrictSum([0, 1], 10, cand, () => true)).toBeNull();
  });
});
