import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BOX_OF, COL_OF, ROW_OF, bit } from '../../engine/grid';
import type { GameModel } from '../../game/model';
import type { Settings } from '../../storage/schema';
import { cageOutline, type Rect } from '../cageOutline';
import { cellLabel } from '../i18n';

export interface BoardHighlights {
  conflicts: Set<number>;
  wrong: Set<number>;
  hintFocus?: Set<number>;
  hintTargets?: Set<number>;
  /** buňka → maska vyřazovaných kandidátů (nápověda) */
  hintElims?: Map<number, number>;
}

export interface BoardProps {
  model: GameModel;
  selected: number;
  onSelect: (cell: number) => void;
  highlights: BoardHighlights;
  settings: Settings;
  flash?: { cell: number; key: number; bad?: boolean } | null;
  celebrate?: boolean;
  hidden?: boolean;
}

/** Index buňky podle bloku a pozice v bloku. */
const cellAt = (box: number, k: number): number =>
  (Math.floor(box / 3) * 3 + Math.floor(k / 3)) * 9 + (box % 3) * 3 + (k % 3);

const CAGE_COLORS = 5;

/** Obarvení klecí tak, aby sousední klece neměly stejný odstín (hladové barvení grafu). */
function cageColors(model: GameModel): Int8Array {
  const cages = model.cages ?? [];
  const colors = new Int8Array(cages.length).fill(-1);
  const order = cages.map((_, k) => k).sort((a, b) => cages[b].cells.length - cages[a].cells.length);
  for (const k of order) {
    const used = new Set<number>();
    for (const c of cages[k].cells) {
      for (const n of [c - 9, c + 9, COL_OF[c] > 0 ? c - 1 : -1, COL_OF[c] < 8 ? c + 1 : -1]) {
        if (n < 0 || n > 80) continue;
        const o = model.cageOf[n];
        if (o >= 0 && o !== k && colors[o] >= 0) used.add(colors[o]);
      }
    }
    let col = 0;
    while (used.has(col) && col < CAGE_COLORS - 1) col++;
    colors[k] = col;
  }
  return colors;
}

export function Board({ model, selected, onSelect, highlights, settings, flash, celebrate, hidden }: BoardProps) {
  const killer = !!model.cages;
  const colors = useMemo(() => (killer ? cageColors(model) : null), [model]);
  const selValue = selected >= 0 ? model.values[selected] : 0;
  const selCage = selected >= 0 ? model.cageOf[selected] : -1;

  // Obrysy klecí: skutečné pozice buněk (mezi bloky jsou silnější čáry), přepočet při změně velikosti.
  const boardRef = useRef<HTMLDivElement>(null);
  const [geom, setGeom] = useState<{ w: number; h: number; rects: Rect[] } | null>(null);
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!killer || !el) return;
    const measure = () => {
      const b = el.getBoundingClientRect();
      if (!b.width) return;
      const rects: Rect[] = new Array(81);
      el.querySelectorAll<HTMLElement>('[data-cell]').forEach((c) => {
        const r = c.getBoundingClientRect();
        rects[Number(c.dataset.cell)] = { x0: r.left - b.left, y0: r.top - b.top, x1: r.right - b.left, y1: r.bottom - b.top };
      });
      setGeom({ w: b.width, h: b.height, rects });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [killer]);
  const outline = useMemo(() => {
    if (!killer || !geom) return null;
    const inset = (geom.rects[0].x1 - geom.rects[0].x0) * 0.08;
    return cageOutline(model.cageOf, geom.rects, inset);
  }, [killer, geom, model]);

  const renderCell = (i: number) => {
    const v = model.values[i];
    const given = model.isGiven(i);
    const cls = ['cell'];
    if (given) cls.push('given');
    else if (v) cls.push('user');
    if (i === selected) cls.push('sel');
    else if (selected >= 0) {
      const inUnit =
        ROW_OF[i] === ROW_OF[selected] || COL_OF[i] === COL_OF[selected] || BOX_OF[i] === BOX_OF[selected];
      if ((settings.highlightPeers && inUnit) || (settings.highlightCage && selCage >= 0 && model.cageOf[i] === selCage))
        cls.push('peer');
    }
    if (settings.highlightSameDigits && selValue && v === selValue && i !== selected) cls.push('same');
    if (highlights.wrong.has(i)) cls.push('wrong');
    else if (settings.highlightConflicts && highlights.conflicts.has(i) && !given) cls.push('conflict');
    if (highlights.hintFocus?.has(i)) cls.push('hint-focus');
    if (highlights.hintTargets?.has(i)) cls.push('hint-target');
    if (flash && flash.cell === i) cls.push(flash.bad ? 'flash-bad' : 'flash');

    let cageEl = null;
    let cageLabel = '';
    if (killer && colors) {
      const k = model.cageOf[i];
      cls.push(`cage-c${colors[k]}`);
      if (k === selCage) cls.push('cage-sel');
      const c = model.cages![k];
      cageLabel = `, klec ${c.cells.length} ${c.cells.length < 5 ? 'buňky' : 'buněk'} se součtem ${c.sum}`;
      const cage = model.cages![k];
      if (cage.cells[0] === i) cageEl = <span class="cage-sum">{cage.sum}</span>;
    }

    const elim = highlights.hintElims?.get(i) ?? 0;
    let content;
    if (v)
      content = (
        <span class="digit" key={flash && flash.cell === i ? flash.key : 'd'}>
          {v}
        </span>
      );
    else if (model.notes[i] || elim) {
      const n = model.notes[i];
      content = (
        <span class="notes">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
            const has = n & bit(d);
            const isElim = elim & bit(d);
            return (
              <span
                class={`note ${has && settings.highlightSameDigits && d === selValue ? 'note-hl' : ''} ${isElim ? 'note-elim' : ''}`}
              >
                {has || isElim ? d : ''}
              </span>
            );
          })}
        </span>
      );
    }
    const label =
      `${cellLabel(i)}, ` +
      (v ? `${v}${given ? ', zadané' : ''}` : model.notes[i] ? `poznámky ${notesText(model.notes[i])}` : 'prázdné') +
      cageLabel;
    return (
      <button
        key={i}
        class={cls.join(' ')}
        role="gridcell"
        aria-selected={i === selected}
        aria-label={label}
        tabIndex={i === selected || (selected < 0 && i === 0) ? 0 : -1}
        data-cell={i}
        style={celebrate ? { animationDelay: `${(ROW_OF[i] + COL_OF[i]) * 35}ms` } : undefined}
        onClick={() => onSelect(i)}
      >
        {cageEl}
        {content}
      </button>
    );
  };

  return (
    <div
      class={`board ${killer ? 'killer' : ''} ${celebrate ? 'celebrate' : ''} ${hidden ? 'board-hidden' : ''}`}
      role="grid"
      aria-label="Hrací mřížka"
      ref={boardRef}
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
        <div class="box" role="presentation" key={b}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => renderCell(cellAt(b, k)))}
        </div>
      ))}
      {outline && geom && (
        <svg class="cage-lines" viewBox={`0 0 ${geom.w} ${geom.h}`} aria-hidden="true">
          {/* klec vybrané buňky nakonec, aby byla nahoře */}
          {[...outline.filter((s) => s.cage !== selCage), ...outline.filter((s) => s.cage === selCage)].map((s) => (
            <line
              class={s.cage === selCage ? 'sel' : undefined}
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

function notesText(mask: number): string {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & bit(d)) out.push(d);
  return out.join(' ');
}
