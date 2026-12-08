import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { gridToString } from '../../engine/grid';
import type { Hint } from '../../engine/hint';
import { GameModel, type MoveResult } from '../../game/model';
import { computeStats, statKey } from '../../game/stats';
import { engine } from '../../worker/client';
import { Board, type BoardHighlights } from '../components/Board';
import { NumberPad, ToolButton } from '../components/Controls';
import { HintSheet } from '../components/HintSheet';
import { Icon } from '../components/Icon';
import { Victory, type VictoryInfo } from '../components/Victory';
import { DIFFICULTY_LABEL, KIND_LONG, formatTime } from '../i18n';
import { startNewGame } from '../newGame';
import { getStorage, navigate, prefersReducedMotion, settings, showToast } from '../state';
import { CageCalculator } from '../components/CageCalculator';

const EMPTY = new Set<number>();

export function GameScreen({ id }: { id: string }) {
  const st = settings.value;
  const [model, setModel] = useState<GameModel | null>(null);
  const [missing, setMissing] = useState(false);
  const [rev, bump] = useReducer((x: number) => x + 1, 0);
  const [selected, setSelected] = useState(-1);
  const [notesMode, setNotesMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [flash, setFlash] = useState<{ cell: number; key: number; bad?: boolean } | null>(null);
  const [victory, setVictory] = useState<VictoryInfo | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [, tick] = useReducer((x: number) => x + 1, 0);

  // ——— načtení ———
  useEffect(() => {
    let alive = true;
    setModel(null);
    setMissing(false);
    setVictory(null);
    setHint(null);
    setSelected(-1);
    getStorage()
      .getGame(id)
      .then((g) => {
        if (!alive) return;
        if (!g || g.status === 'completed') setMissing(true);
        else setModel(GameModel.fromSaved(g));
      })
      .catch(() => alive && setMissing(true));
    return () => {
      alive = false;
    };
  }, [id]);

  // ——— časovač ———
  const running = !!model && model.status === 'playing' && !paused && !victory;
  const timer = useRef({ running: false, last: 0 });
  const accrue = useCallback(() => {
    const t = timer.current;
    if (!t.running || !model) return;
    const now = performance.now();
    model.elapsedMs += now - t.last;
    t.last = now;
  }, [model]);
  useEffect(() => {
    if (!running) return;
    timer.current = { running: true, last: performance.now() };
    const h = setInterval(() => {
      accrue();
      tick(0);
    }, 500);
    return () => {
      accrue();
      timer.current.running = false;
      clearInterval(h);
    };
  }, [running, accrue]);

  // ——— ukládání ———
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const saveNow = useCallback(() => {
    clearTimeout(saveTimer.current);
    if (!model || model.status !== 'playing') return;
    accrue();
    getStorage()
      .saveGame(model.toSaved())
      .catch(() => showToast('Hru se nepodařilo uložit.'));
  }, [model, accrue]);
  const scheduleSave = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveNow, 250);
  }, [saveNow]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        accrue();
        setPaused(true);
        saveNow();
      }
    };
    const onHide = () => saveNow();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    // pravidelné uložení času i bez tahů
    const periodic = setInterval(() => model?.status === 'playing' && saveNow(), 15_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      clearInterval(periodic);
      saveNow();
    };
  }, [saveNow, accrue, model]);

  // ——— dokončení ———
  const finish = useCallback(async () => {
    if (!model) return;
    accrue();
    timer.current.running = false;
    const storage = getStorage();
    const before = computeStats(await storage.listCompleted())[statKey(model.puzzle.kind, model.puzzle.difficulty)];
    const record = {
      id: model.id,
      kind: model.puzzle.kind,
      difficulty: model.puzzle.difficulty,
      timeMs: Math.round(model.elapsedMs),
      mistakes: model.mistakes,
      hintsUsed: model.hintsUsed,
      completedAt: model.completedAt ?? Date.now(),
    };
    await storage.addCompleted(record);
    await storage.deleteGame(model.id);
    setSelected(-1);
    setHint(null);
    if (!prefersReducedMotion()) setCelebrate(true);
    setTimeout(
      () =>
        setVictory({
          kind: record.kind,
          difficulty: record.difficulty,
          timeMs: record.timeMs,
          mistakes: record.mistakes,
          hintsUsed: record.hintsUsed,
          previousBestMs: before?.bestMs ?? null,
          solvedCount: (before?.count ?? 0) + 1,
        }),
      prefersReducedMotion() ? 0 : 900,
    );
  }, [model, accrue]);

  const after = useCallback(
    (r: MoveResult | null) => {
      if (!r) return;
      bump(0);
      if (r.move.kind === 'value' || r.move.kind === 'hint') {
        const cell = r.move.changes[0].cell;
        const key = Date.now();
        setFlash({ cell, key, bad: r.wrong && st.errorCheck === 'immediate' });
        setTimeout(() => setFlash((f) => (f?.key === key ? null : f)), 400);
      }
      if (r.completed) {
        saveTimer.current && clearTimeout(saveTimer.current);
        void finish();
      } else scheduleSave();
    },
    [finish, scheduleSave, st.errorCheck],
  );

  // ——— akce ———
  const canPlay = !!model && model.status === 'playing' && !paused && !victory;
  const opts = { autoRemoveNotes: st.autoRemoveNotes };

  const inputDigit = (d: number, forceNote = false) => {
    if (!canPlay || !model) return;
    if (selected < 0) {
      showToast('Nejdřív vyber buňku.');
      return;
    }
    if ((notesMode || forceNote) && !model.values[selected]) after(model.toggleNote(selected, d));
    else if (!(notesMode || forceNote)) after(model.setValue(selected, d, opts));
  };
  const erase = () => canPlay && model && selected >= 0 && after(model.erase(selected));
  const undo = () => {
    if (!canPlay || !model) return;
    const m = model.undo();
    if (m) {
      setSelected(m.changes[0].cell);
      bump(0);
      scheduleSave();
    }
  };
  const redo = () => {
    if (!canPlay || !model) return;
    const m = model.redo();
    if (m) {
      setSelected(m.changes[0].cell);
      bump(0);
      scheduleSave();
    }
  };
  const toggleNotes = () => {
    if (!canPlay || !model) return;
    const r = model.toggleAllNotes();
    if (!r) {
      showToast('Poznámky jsou už kompletní.');
      return;
    }
    bump(0);
    scheduleSave();
  };
  const togglePause = () => {
    if (!model || victory) return;
    setPaused((p) => !p);
    setHint(null);
  };

  const requestHint = async () => {
    if (!canPlay || !model || hintBusy) return;
    setHintBusy(true);
    try {
      const h = await engine.hint(model.puzzle, gridToString(model.values), selected >= 0 ? selected : undefined);
      if (h.type === 'step' || h.type === 'reveal') {
        model.hintsUsed++;
        scheduleSave();
        const target = h.type === 'step' ? h.step.placements[0]?.cell : h.cell;
        if (target !== undefined) setSelected(target);
      }
      setHint(h);
    } catch {
      showToast('Nápovědu se nepodařilo najít.');
    } finally {
      setHintBusy(false);
    }
  };
  const applyHint = () => {
    if (!model || !hint) return;
    const cell = hint.type === 'step' ? hint.step.placements[0]?.cell : hint.type === 'reveal' ? hint.cell : undefined;
    setHint(null);
    if (cell !== undefined) {
      setSelected(cell);
      after(model.reveal(cell, opts, false));
    }
  };
  const revealSelected = () => {
    if (!model) return;
    const cell = selected >= 0 && !model.values[selected] ? selected : -1;
    setHint(null);
    if (cell < 0) {
      showToast('Vyber prázdnou buňku.');
      return;
    }
    after(model.reveal(cell, opts, true));
  };
  const fixMistakes = () => {
    if (!model) return;
    setHint(null);
    after(model.eraseWrong());
  };

  // ——— klávesnice (hardwarová klávesnice iPadu) ———
  const keyRef = useRef<(e: KeyboardEvent) => void>();
  keyRef.current = (e: KeyboardEvent) => {
    if (!model) return;
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select, .overlay, .sheet')) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key;
    if (mod && key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod || e.altKey) return;
    const digitFromCode = /^(Digit|Numpad)([1-9])$/.exec(e.code)?.[2];
    if (digitFromCode || /^[1-9]$/.test(key)) {
      e.preventDefault();
      inputDigit(Number(digitFromCode ?? key), e.shiftKey);
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (moves[key]) {
      e.preventDefault();
      if (paused) return;
      const [dr, dc] = moves[key];
      const cur = selected < 0 ? 40 : selected;
      const r = (Math.floor(cur / 9) + dr + 9) % 9;
      const c = ((cur % 9) + dc + 9) % 9;
      setSelected(selected < 0 ? 40 : r * 9 + c);
      return;
    }
    switch (key) {
      case 'Backspace':
      case 'Delete':
      case '0':
        e.preventDefault();
        erase();
        break;
      case 'n':
      case 'N':
        setNotesMode((m) => !m);
        break;
      case 'h':
      case 'H':
        void requestHint();
        break;
      case 'p':
      case 'P':
      case ' ':
        e.preventDefault();
        togglePause();
        break;
      case 'Escape':
        if (hint) setHint(null);
        else setSelected(-1);
        break;
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current?.(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // Fokus na vybranou buňku kvůli VoiceOveru a klávesnici.
  useEffect(() => {
    if (selected < 0) return;
    const el = document.querySelector<HTMLElement>(`.board [data-cell="${selected}"]`);
    if (el && document.activeElement?.closest('.board')) el.focus({ preventScroll: true });
  }, [selected]);

  // ——— zvýraznění ———
  const highlights: BoardHighlights = useMemo(() => {
    if (!model) return { conflicts: EMPTY, wrong: EMPTY };
    const full = model.isFull();
    const showWrong = st.errorCheck === 'immediate' || (st.errorCheck === 'end' && full);
    const h: BoardHighlights = {
      conflicts: model.conflicts(),
      wrong: showWrong ? new Set(model.wrongCells()) : EMPTY,
    };
    if (hint?.type === 'step') {
      h.hintFocus = new Set(hint.step.focusCells);
      h.hintTargets = new Set(hint.step.placements.map((p) => p.cell));
    } else if (hint?.type === 'reveal') h.hintTargets = new Set([hint.cell]);
    else if (hint?.type === 'mistake') h.wrong = new Set(hint.cells);
    return h;
  }, [model, rev, hint, st.errorCheck]);

  if (missing) {
    return (
      <div class="screen">
        <header class="nav">
          <button class="nav-back" onClick={() => navigate('')}>
            <Icon name="back" /> Hry
          </button>
        </header>
        <div class="empty">
          <p>Tato hra už neexistuje – mohla být dokončena nebo smazána.</p>
          <button class="btn primary" onClick={() => navigate('')}>
            Zpět na Moje hry
          </button>
        </div>
      </div>
    );
  }
  if (!model) return <div class="screen loading" aria-busy="true" />;

  const full = model.isFull();
  const solved = model.status === 'completed';
  const selValue = selected >= 0 ? model.values[selected] : 0;
  const killer = !!model.cages;
  const selCage = killer && selected >= 0 ? model.cageOf[selected] : -1;

  return (
    <div class={`screen game-screen ${killer ? 'is-killer' : ''}`}>
      <header class="game-header">
        <button class="nav-back" onClick={() => navigate('')} aria-label="Zpět na Moje hry">
          <Icon name="back" />
          <span>Hry</span>
        </button>
        <div class="game-title">
          <strong>{DIFFICULTY_LABEL[model.puzzle.difficulty]}</strong>
          <span>{KIND_LONG[model.puzzle.kind]}</span>
        </div>
        <button
          class="timer-btn"
          onClick={togglePause}
          aria-label={paused ? 'Pokračovat ve hře' : 'Pozastavit hru'}
          disabled={solved}
        >
          <span class="timer" aria-live="off">
            {formatTime(model.elapsedMs)}
          </span>
          <Icon name={paused ? 'play' : 'pause'} size={20} />
        </button>
      </header>
      <div class="game-status" aria-live="polite">
        {st.errorCheck === 'immediate' && <span>Chyby: {model.mistakes}</span>}
        <span>Nápovědy: {model.hintsUsed}</span>
        <span>{model.filledPercent()} %</span>
      </div>

      <main class="game-main">
        <div class="board-area">
          <div class="board-wrap">
            <Board
              model={model}
              selected={paused ? -1 : selected}
              onSelect={(i) => !paused && !solved && setSelected(i)}
              highlights={highlights}
              settings={st}
              flash={flash}
              celebrate={celebrate}
              hidden={paused}
            />
            {paused && (
              <div class="pause-cover">
                <p>Hra je pozastavena</p>
                <button class="btn primary" onClick={togglePause}>
                  <Icon name="play" size={18} /> Pokračovat
                </button>
              </div>
            )}
          </div>
        </div>

        <div class="controls">
          {full && !solved && (
            <div class="banner warn" role="status">
              {st.errorCheck === 'off'
                ? 'Mřížka je plná, ale řešení zatím nesedí.'
                : 'Mřížka obsahuje chyby – jsou označené červeně.'}
            </div>
          )}
          <div class="toolbar">
            <ToolButton icon="undo" label="Zpět" onClick={undo} disabled={!model.canUndo || !canPlay} />
            <ToolButton icon="redo" label="Znovu" onClick={redo} disabled={!model.canRedo || !canPlay} />
            <ToolButton icon="erase" label="Guma" onClick={erase} disabled={!canPlay} class="tool-erase" />
            <ToolButton
              icon="pencil"
              label="Poznámky"
              onClick={() => setNotesMode((m) => !m)}
              active={notesMode}
              badge={notesMode ? 'ZAP' : 'VYP'}
            />
            {killer ? (
              <ToolButton icon="calc" label="Součty" onClick={() => setCalcOpen(true)} disabled={!canPlay} />
            ) : (
              <ToolButton
                icon="grid"
                label="Kandidáti"
                onClick={toggleNotes}
                disabled={!canPlay}
                active={!!model?.autoNotesShown}
              />
            )}
            <ToolButton icon="bulb" label="Nápověda" onClick={requestHint} disabled={!canPlay || hintBusy} />
          </div>
          <NumberPad
            onDigit={(d) => inputDigit(d)}
            onErase={erase}
            remaining={(d) => model.remaining(d)}
            showRemaining={st.showRemainingCounts}
            notesMode={notesMode}
            activeDigit={selValue}
          />
        </div>
      </main>

      {hint && (
        <HintSheet
          hint={hint}
          onApply={applyHint}
          onReveal={revealSelected}
          onClose={() => setHint(null)}
          onFixMistakes={fixMistakes}
        />
      )}
      {calcOpen && (
        <CageCalculator
          model={model}
          cageIndex={selCage}
          onClose={() => setCalcOpen(false)}
        />
      )}
      {victory && (
        <Victory
          info={victory}
          onNewGame={() => startNewGame(victory.kind, victory.difficulty, true)}
          onHome={() => navigate('')}
        />
      )}
    </div>
  );
}
