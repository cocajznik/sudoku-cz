export type GameKind = 'classic' | 'killer';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'diabolic';

export const CLASSIC_DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert', 'diabolic'];
export const KILLER_DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

/** 81 znaků '0'–'9', 0 = prázdná buňka, index = řádek*9 + sloupec. */
export type GridString = string;

export interface Cage {
  /** Indexy buněk 0–80, seřazené vzestupně (první = levý horní roh klece). */
  cells: number[];
  sum: number;
}

export interface PuzzleRating {
  /** Nejtěžší potřebná úroveň techniky (1–5), 6 = logikou z knihovny nevyřešitelné. */
  maxTier: number;
  hardest: TechniqueId | 'guess';
  score: number;
}

export interface Puzzle {
  id: string;
  kind: GameKind;
  difficulty: Difficulty;
  givens: GridString;
  solution: GridString;
  cages?: Cage[];
  rating: PuzzleRating;
  source: 'generated' | 'bank';
  seed?: number;
}

export type TechniqueId =
  | 'naked-single'
  | 'hidden-single'
  | 'cage-combination'
  | 'naked-pair'
  | 'hidden-pair'
  | 'pointing'
  | 'box-line'
  | 'cage-unit'
  | 'rule-of-45'
  | 'naked-triple'
  | 'hidden-triple'
  | 'naked-quad'
  | 'hidden-quad'
  | 'x-wing'
  | 'rule-of-45-multi'
  | 'swordfish'
  | 'xy-wing'
  | 'xyz-wing'
  | 'jellyfish'
  | 'simple-coloring';

export interface Placement {
  cell: number;
  digit: number;
}

export interface Elimination {
  cell: number;
  /** Bitová maska odstraňovaných číslic (bit d-1). */
  digits: number;
}

export interface Step {
  technique: TechniqueId;
  placements: Placement[];
  eliminations: Elimination[];
  /** Buňky, o které se úvaha opírá (zvýraznit v nápovědě). */
  focusCells: number[];
  explanation: string;
}
