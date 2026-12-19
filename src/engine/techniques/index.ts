import type { Step, TechniqueId } from '../types';
import { cageCombination, cageUnit, rule45 } from './cages';
import { simpleColoring } from './chains';
import { fish } from './fish';
import { boxLine, pointing } from './intersections';
import { hiddenSingle, nakedSingle } from './singles';
import type { Accept, LogicState } from './state';
import { hiddenSubset, nakedSubset } from './subsets';
import { xyWing, xyzWing } from './wings';

export interface Technique {
  id: TechniqueId;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  /** Body za první použití (každé další za polovinu). */
  cost: number;
  killerOnly?: boolean;
  /** `accept` umožní přeskočit nálezy, které volající nechce (jinak se vrátí první). */
  find(s: LogicState, accept?: Accept): Step | null;
}

/** Seřazeno podle náročnosti – logický řešič vždy použije první techniku, která něco najde. */
export const TECHNIQUES: Technique[] = [
  { id: 'hidden-single', name: 'Skrytá jednička', tier: 1, cost: 1, find: hiddenSingle },
  { id: 'naked-single', name: 'Jediný kandidát', tier: 1, cost: 2, find: nakedSingle },
  { id: 'cage-combination', name: 'Kombinace klece', tier: 1, cost: 3, killerOnly: true, find: cageCombination },
  { id: 'pointing', name: 'Ukazující dvojice/trojice', tier: 2, cost: 10, find: pointing },
  { id: 'box-line', name: 'Redukce blok–řada', tier: 2, cost: 12, find: boxLine },
  { id: 'naked-pair', name: 'Nahá dvojice', tier: 2, cost: 15, find: nakedSubset(2) },
  { id: 'cage-unit', name: 'Klec a jednotka', tier: 2, cost: 15, killerOnly: true, find: cageUnit },
  { id: 'hidden-pair', name: 'Skrytá dvojice', tier: 2, cost: 20, find: hiddenSubset(2) },
  { id: 'rule-of-45', name: 'Pravidlo 45', tier: 2, cost: 20, killerOnly: true, find: rule45(false) },
  { id: 'naked-triple', name: 'Nahá trojice', tier: 3, cost: 30, find: nakedSubset(3) },
  { id: 'x-wing', name: 'X-Wing', tier: 3, cost: 40, find: fish(2) },
  { id: 'hidden-triple', name: 'Skrytá trojice', tier: 3, cost: 40, find: hiddenSubset(3) },
  { id: 'rule-of-45-multi', name: 'Pravidlo 45 (více řad)', tier: 3, cost: 40, killerOnly: true, find: rule45(true) },
  { id: 'naked-quad', name: 'Nahá čtveřice', tier: 3, cost: 60, find: nakedSubset(4) },
  { id: 'hidden-quad', name: 'Skrytá čtveřice', tier: 3, cost: 70, find: hiddenSubset(4) },
  { id: 'swordfish', name: 'Swordfish', tier: 4, cost: 80, find: fish(3) },
  { id: 'xy-wing', name: 'XY-Wing', tier: 4, cost: 80, find: xyWing },
  { id: 'xyz-wing', name: 'XYZ-Wing', tier: 4, cost: 100, find: xyzWing },
  { id: 'simple-coloring', name: 'Jednoduché barvení', tier: 5, cost: 120, find: simpleColoring },
  { id: 'jellyfish', name: 'Jellyfish', tier: 5, cost: 150, find: fish(4) },
];

export const TECHNIQUE_BY_ID: Record<TechniqueId, Technique> = Object.fromEntries(
  TECHNIQUES.map((t) => [t.id, t]),
) as Record<TechniqueId, Technique>;

export function techniqueName(id: TechniqueId | 'guess'): string {
  return id === 'guess' ? 'Zkoušení (větvení)' : TECHNIQUE_BY_ID[id].name;
}

/**
 * Najde nejjednodušší další krok (do zadané úrovně a „ceny“ techniky).
 * Techniky jsou seřazené podle ceny, takže maxCost jemněji omezuje i uvnitř úrovně.
 */
export function findNextStep(
  s: LogicState,
  maxTier = 5,
  maxCost = Infinity,
): { step: Step; technique: Technique } | null {
  const killer = !!s.cages;
  for (const t of TECHNIQUES) {
    if (t.tier > maxTier || t.cost > maxCost) break;
    if (t.killerOnly && !killer) continue;
    const step = t.find(s);
    if (step) return { step, technique: t };
  }
  return null;
}

export { createLogicState, applyStep, cloneState, type LogicState } from './state';
