import { POPCOUNT, UNITS, UNITS_OF, bit, cellName, digitsOf, unitName } from '../grid';
import { COMBOS, restrictSum } from '../killer';
import type { Cage, Elimination, Step } from '../types';
import { collectEliminations, makeStep, mustDiffer, type Accept, type LogicState } from './state';

interface CageView {
  cage: Cage;
  empties: number[];
  rem: number;
  placed: number;
}

function cageView(s: LogicState, cage: Cage): CageView {
  const empties: number[] = [];
  let rem = cage.sum;
  let placed = 0;
  for (const c of cage.cells) {
    if (s.grid[c]) {
      rem -= s.grid[c];
      placed |= bit(s.grid[c]);
    } else empties.push(c);
  }
  return { cage, empties, rem, placed };
}

function eliminationsFromMasks(s: LogicState, cells: number[], masks: Uint16Array): Elimination[] {
  const out: Elimination[] = [];
  cells.forEach((c, k) => {
    const d = s.cand[c] & ~masks[k];
    if (d) out.push({ cell: c, digits: d });
  });
  return out;
}

function comboText(n: number, sum: number, placed: number, union: number): string {
  const list = COMBOS[n]?.[sum]?.filter((m) => (m & placed) === 0 && (m & ~union) === 0) ?? [];
  if (!list.length || list.length > 6) return '';
  return ' Možné kombinace: ' + list.map((m) => digitsOf(m).join('+')).join(', ') + '.';
}

const always = (): boolean => true;

/** Kombinace klece: číslice, které nepatří do žádné proveditelné kombinace, se vyloučí. */
export function cageCombination(s: LogicState, accept?: Accept): Step | null {
  if (!s.cages) return null;
  for (const cage of s.cages) {
    const v = cageView(s, cage);
    if (!v.empties.length) continue;
    const res = restrictSum(v.empties, v.rem, s.cand, always);
    if (!res) continue;
    const elims = eliminationsFromMasks(s, v.empties, res);
    if (!elims.length) continue;
    let union = 0;
    for (const m of res) union |= m;
    const step = makeStep(
      'cage-combination',
      `Klec se součtem ${cage.sum} (${cage.cells.length} ${cellsWord(cage.cells.length)}): ` +
        `zbývající buňky musí dát součet ${v.rem}.` +
        comboText(v.empties.length, v.rem, v.placed, union) +
        ' Číslice, které se do žádné kombinace nevejdou, lze vyloučit.',
      cage.cells,
      elims,
    );
    if (!accept || accept(step)) return step;
  }
  return null;
}

/** Interakce klece a jednotky. */
export function cageUnit(s: LogicState, accept?: Accept): Step | null {
  if (!s.cages) return null;
  // (a) Číslice v jednotce může být jen v buňkách jedné klece → klec ji musí obsahovat.
  for (let u = 0; u < 27; u++) {
    const unit = UNITS[u];
    let placed = 0;
    for (const i of unit) if (s.grid[i]) placed |= bit(s.grid[i]);
    for (let d = 1; d <= 9; d++) {
      if (placed & bit(d)) continue;
      const pos = unit.filter((i) => !s.grid[i] && s.cand[i] & bit(d));
      if (pos.length < 2) continue;
      const k = s.cageOf[pos[0]];
      if (k < 0 || !pos.every((i) => s.cageOf[i] === k)) continue;
      const cage = s.cages[k];
      if (cage.cells.every((c) => unit.includes(c)) && cage.cells.length === pos.length) continue;
      const v = cageView(s, cage);
      const res = restrictSum(v.empties, v.rem, s.cand, always, bit(d));
      if (!res) continue;
      const elims = eliminationsFromMasks(s, v.empties, res);
      if (elims.length) {
        const step = makeStep(
          'cage-unit',
          `V ${unitName(u)} může být číslice ${d} jen v buňkách klece se součtem ${cage.sum}, ` +
            `takže tato klec musí číslici ${d} obsahovat. Kombinace bez ${d} odpadají.`,
          [...new Set([...pos, ...cage.cells])],
          elims,
        );
        if (!accept || accept(step)) return step;
      }
    }
  }
  // (b) Číslice, kterou klec musí obsahovat, leží v kleci jen v jedné jednotce → mimo klec ji v té jednotce vyloučit.
  for (const cage of s.cages) {
    const v = cageView(s, cage);
    const n = v.empties.length;
    if (n < 2) continue;
    let union = 0;
    for (const c of v.empties) union |= s.cand[c];
    const combos = COMBOS[n][v.rem]?.filter((m) => (m & v.placed) === 0 && (m & ~union) === 0) ?? [];
    if (!combos.length) continue;
    let required = 0x1ff;
    for (const m of combos) required &= m;
    for (const d of digitsOf(required)) {
      const pos = v.empties.filter((c) => s.cand[c] & bit(d));
      if (!pos.length) continue;
      for (const u of UNITS_OF[pos[0]]) {
        if (!pos.every((c) => UNITS[u].includes(c))) continue;
        const targets = UNITS[u].filter((c) => !cage.cells.includes(c));
        const elims = collectEliminations(s, targets, bit(d));
        if (elims.length) {
          const step = makeStep(
            'cage-unit',
            `Klec se součtem ${cage.sum} musí obsahovat číslici ${d} (je ve všech možných kombinacích) ` +
              `a v kleci může ležet jen v ${unitName(u)}. Jinde v ${unitName(u)} proto ${d} být nemůže.`,
            [...cage.cells],
            elims,
          );
          if (!accept || accept(step)) return step;
        }
      }
    }
  }
  return null;
}

interface Region {
  name: string;
  cells: number[];
  units: number;
}

const REGIONS_SINGLE: Region[] = [];
const REGIONS_MULTI: Region[] = [];
for (let u = 0; u < 27; u++) REGIONS_SINGLE.push({ name: unitName(u), cells: UNITS[u], units: 1 });
for (const [base, word] of [
  [0, 'řádcích'],
  [9, 'sloupcích'],
] as const) {
  for (let len = 2; len <= 3; len++) {
    for (let start = 0; start + len <= 9; start++) {
      const cells: number[] = [];
      for (let l = start; l < start + len; l++) cells.push(...UNITS[base + l]);
      REGIONS_MULTI.push({ name: `${word} ${start + 1}–${start + len}`, cells, units: len });
    }
  }
}

function cellsWord(n: number): string {
  return n === 1 ? 'buňka' : n < 5 ? 'buňky' : 'buněk';
}

/** Pravidlo 45 (innies/outies) pro jednotlivé jednotky, nebo pro skupiny 2–3 řádků/sloupců. */
export function rule45(multi: boolean) {
  const regions = multi ? REGIONS_MULTI : REGIONS_SINGLE;
  return (s: LogicState, accept?: Accept): Step | null => {
    if (!s.cages) return null;
    const cages = s.cages;
    for (const region of regions) {
      const inRegion = new Set(region.cells);
      const total = 45 * region.units;
      let sIn = 0;
      const partial: number[] = [];
      const touched = new Set<number>();
      for (const c of region.cells) if (s.cageOf[c] >= 0) touched.add(s.cageOf[c]);
      for (const k of touched) {
        if (cages[k].cells.every((c) => inRegion.has(c))) sIn += cages[k].sum;
        else partial.push(k);
      }
      if (!partial.length) continue;
      const innies = region.cells.filter((c) => partial.includes(s.cageOf[c]));
      const outies: number[] = [];
      let sPartial = 0;
      for (const k of partial) {
        sPartial += cages[k].sum;
        for (const c of cages[k].cells) if (!inRegion.has(c)) outies.push(c);
      }
      const variants: [number[], number, boolean][] = [
        [innies, total - sIn, true],
        [outies, sPartial - (total - sIn), false],
      ];
      for (const [cells, target, inside] of variants) {
        const empties = cells.filter((c) => !s.grid[c]);
        if (empties.length < 1 || empties.length > 4) continue;
        const filled = cells.reduce((a, c) => a + s.grid[c], 0);
        const rem = target - filled;
        const res = restrictSum(empties, rem, s.cand, (a, b) => mustDiffer(s, a, b));
        if (!res) continue;
        const elims = eliminationsFromMasks(s, empties, res);
        const placements =
          empties.length === 1 && POPCOUNT[res[0]] === 1 ? [{ cell: empties[0], digit: rem }] : [];
        if (!elims.length && !placements.length) continue;
        const where = inside ? 'uvnitř' : 'vně';
        const explanation =
          `Pravidlo 45: součet všech čísel v ${region.name} je ${total}. ` +
          (inside
            ? `Klece ležící celé uvnitř dávají ${sIn}, takže buňky ${cells.map(cellName).join(', ')} mají součet ${target}.`
            : `Klece zasahující do této oblasti mají součet ${sIn + sPartial}, takže buňky ${where} ` +
              `(${cells.map(cellName).join(', ')}) mají součet ${target}.`);
        const step = makeStep(multi ? 'rule-of-45-multi' : 'rule-of-45', explanation, cells, elims, placements);
        if (!accept || accept(step)) return step;
      }
    }
    return null;
  };
}
