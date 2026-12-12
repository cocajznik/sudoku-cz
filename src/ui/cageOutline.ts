/**
 * Obrysy klecí (killer) jako souvislé úsečky odsazené dovnitř klece.
 *
 * Každá buňka kreslí čáru na stranách, kde soused patří do jiné klece. Konce čar:
 * - vypouklý roh (kolmá strana buňky je také hranice) → roh odsazený o `d`,
 * - rovné pokračování (soused má tutéž hranici) → střed mezery mezi buňkami,
 * - vydutý roh (soused hranici nemá) → čára pokračuje o `d` do sousední buňky,
 *   kde se potká s kolmou čárou.
 * Navazující úsečky se nakonec slijí, aby čárkování nebylo přerušované.
 */

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Segment {
  cage: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const EPS = 0.75;

export function cageOutline(cageOf: ArrayLike<number>, rects: Rect[], inset: number): Segment[] {
  const same = (i: number, r: number, c: number) =>
    r >= 0 && r < 9 && c >= 0 && c < 9 && cageOf[r * 9 + c] === cageOf[i];
  const raw: Segment[] = [];
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const R = rects[i];
    const k = cageOf[i];
    if (k < 0) continue;
    const bT = !same(i, r - 1, c);
    const bB = !same(i, r + 1, c);
    const bL = !same(i, r, c - 1);
    const bR = !same(i, r, c + 1);

    // Konec vodorovné čáry na straně dr (-1 nahoře / +1 dole) směrem dc (-1 vlevo / +1 vpravo).
    const hEnd = (dr: number, dc: number): number => {
      const perp = dc < 0 ? bL : bR;
      if (perp) return dc < 0 ? R.x0 + inset : R.x1 - inset;
      const N = rects[i + dc];
      const nHas = !same(i + dc, r + dr, c + dc);
      if (nHas) return dc < 0 ? (N.x1 + R.x0) / 2 : (R.x1 + N.x0) / 2;
      return dc < 0 ? N.x1 - inset : N.x0 + inset;
    };
    // Konec svislé čáry na straně dc směrem dr.
    const vEnd = (dc: number, dr: number): number => {
      const perp = dr < 0 ? bT : bB;
      if (perp) return dr < 0 ? R.y0 + inset : R.y1 - inset;
      const N = rects[i + dr * 9];
      const nHas = !same(i + dr * 9, r + dr, c + dc);
      if (nHas) return dr < 0 ? (N.y1 + R.y0) / 2 : (R.y1 + N.y0) / 2;
      return dr < 0 ? N.y1 - inset : N.y0 + inset;
    };

    if (bT) raw.push({ cage: k, x1: hEnd(-1, -1), y1: R.y0 + inset, x2: hEnd(-1, 1), y2: R.y0 + inset });
    if (bB) raw.push({ cage: k, x1: hEnd(1, -1), y1: R.y1 - inset, x2: hEnd(1, 1), y2: R.y1 - inset });
    if (bL) raw.push({ cage: k, x1: R.x0 + inset, y1: vEnd(-1, -1), x2: R.x0 + inset, y2: vEnd(-1, 1) });
    if (bR) raw.push({ cage: k, x1: R.x1 - inset, y1: vEnd(1, -1), x2: R.x1 - inset, y2: vEnd(1, 1) });
  }
  return merge(raw);
}

/** Slije navazující úsečky na stejné přímce ve stejné kleci. */
function merge(segs: Segment[]): Segment[] {
  const horiz = segs.filter((s) => Math.abs(s.y1 - s.y2) < EPS);
  const vert = segs.filter((s) => Math.abs(s.y1 - s.y2) >= EPS);
  const out: Segment[] = [];
  const run = (list: Segment[], line: (s: Segment) => number, a: (s: Segment) => number, b: (s: Segment) => number, set: (s: Segment, v: number) => void) => {
    list.sort((p, q) => p.cage - q.cage || line(p) - line(q) || a(p) - a(q));
    let cur: Segment | null = null;
    for (const s of list) {
      if (cur && cur.cage === s.cage && Math.abs(line(cur) - line(s)) < EPS && a(s) <= b(cur) + EPS) {
        set(cur, Math.max(b(cur), b(s)));
      } else {
        if (cur) out.push(cur);
        cur = { ...s };
      }
    }
    if (cur) out.push(cur);
  };
  run(horiz, (s) => s.y1, (s) => s.x1, (s) => s.x2, (s, v) => (s.x2 = v));
  run(vert, (s) => s.x1, (s) => s.y1, (s) => s.y2, (s, v) => (s.y2 = v));
  return out;
}
