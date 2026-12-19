import type { Difficulty, GameKind } from '../engine/types';

export const KIND_LABEL: Record<GameKind, string> = {
  classic: 'Klasické',
  killer: 'Killer',
};

export const KIND_LONG: Record<GameKind, string> = {
  classic: 'Klasické sudoku',
  killer: 'Killer sudoku',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Snadná',
  medium: 'Střední',
  hard: 'Těžká',
  expert: 'Expert',
  diabolic: 'Ďábelská',
};

export const DIFFICULTY_DESC: Record<GameKind, Partial<Record<Difficulty, string>>> = {
  classic: {
    easy: 'Přes polovinu čísel už je vyplněná',
    medium: 'Méně čísel, stačí hledat jediná možná místa',
    hard: 'Jediní kandidáti a ukazující skupiny',
    expert: 'Ukazující skupiny a dvojice',
    diabolic: 'Trojice a X-Wing',
  },
  killer: {
    easy: 'Hodně zadaných čísel a malé klece',
    medium: 'Méně zadaných čísel, malé klece',
    hard: 'Málo zadaných čísel, víc vylučování',
    expert: 'Skoro bez zadaných čísel, pravidlo 45',
  },
};

/** 75 000 ms → „1:15“, 3 723 000 ms → „1:02:03“ */
export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const dateFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit' });

/** Relativní datum: „dnes 14:05“, „včera 9:30“, jinak „3. 12. 2026“. */
export function formatDate(ts: number, now = Date.now()): string {
  const d = new Date(ts);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (diffDays === 0) return `dnes ${timeFmt.format(d)}`;
  if (diffDays === 1) return `včera ${timeFmt.format(d)}`;
  return dateFmt.format(d);
}

/** České skloňování: plural(3, 'hra', 'hry', 'her') → „3 hry“. */
export function plural(n: number, one: string, few: string, many: string): string {
  const w = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return `${n} ${w}`;
}

export function cellLabel(i: number): string {
  return `Řádek ${Math.floor(i / 9) + 1}, sloupec ${(i % 9) + 1}`;
}
