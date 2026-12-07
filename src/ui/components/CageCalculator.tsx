import { useMemo, useState } from 'preact/hooks';
import { bit } from '../../engine/grid';
import { combinations } from '../../engine/killer';
import type { GameModel } from '../../game/model';
import { Icon } from './Icon';

/** Výchozí vyloučené a povinné číslice pro klec podle aktuálního stavu hry. */
function cageDefaults(model: GameModel, k: number): { size: number; sum: number; include: number; exclude: number } {
  const cage = model.cages![k];
  let include = 0;
  let possible = 0;
  for (const c of cage.cells) {
    if (model.values[c]) include |= bit(model.values[c]);
    else possible |= model.candidatesOf(c);
  }
  const exclude = 0x1ff & ~(possible | include);
  return { size: cage.cells.length, sum: cage.sum, include, exclude };
}

/** Kalkulačka kombinací součtů pro killer sudoku. */
export function CageCalculator({
  model,
  cageIndex,
  onClose,
}: {
  model: GameModel;
  cageIndex: number;
  onClose: () => void;
}) {
  const init = useMemo(
    () => (cageIndex >= 0 && model.cages ? cageDefaults(model, cageIndex) : { size: 3, sum: 15, include: 0, exclude: 0 }),
    [model, cageIndex],
  );
  const [size, setSize] = useState(init.size);
  const [sum, setSum] = useState(init.sum);
  const [include, setInclude] = useState(init.include);
  const [exclude, setExclude] = useState(init.exclude);

  const combos = combinations(size, sum, { include, exclude });
  const possibleCount = combos.filter((c) => c.possible).length;
  let union = 0;
  let common = 0x1ff;
  for (const c of combos)
    if (c.possible) {
      union |= c.mask;
      common &= c.mask;
    }

  const cycle = (d: number) => {
    const b = bit(d);
    // neutrální → povinná → vyloučená → neutrální
    if (include & b) {
      setInclude(include & ~b);
      setExclude(exclude | b);
    } else if (exclude & b) setExclude(exclude & ~b);
    else setInclude(include | b);
  };

  const minSum = (size * (size + 1)) / 2;
  const maxSum = (size * (19 - size)) / 2;

  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet calc" role="dialog" aria-modal="true" aria-label="Kalkulačka součtů">
        <div class="sheet-head">
          <span class="sheet-icon">
            <Icon name="calc" size={20} />
          </span>
          <h2>Kombinace součtů</h2>
          <button class="icon-btn" onClick={onClose} aria-label="Zavřít">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div class="calc-inputs">
          <label>
            <span>Buněk</span>
            <Stepper value={size} min={1} max={9} onChange={(v) => { setSize(v); setSum(Math.min(Math.max(sum, (v * (v + 1)) / 2), (v * (19 - v)) / 2)); }} />
          </label>
          <label>
            <span>Součet</span>
            <Stepper value={sum} min={minSum} max={maxSum} onChange={setSum} />
          </label>
        </div>
        <div class="calc-digits" role="group" aria-label="Číslice: klepnutím přepneš povinná / vyloučená">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
            const state = include & bit(d) ? 'inc' : exclude & bit(d) ? 'exc' : '';
            return (
              <button
                class={`chip ${state}`}
                onClick={() => cycle(d)}
                aria-label={`${d}: ${state === 'inc' ? 'povinná' : state === 'exc' ? 'vyloučená' : 'libovolná'}`}
              >
                {d}
              </button>
            );
          })}
        </div>
        <p class="calc-legend">Klepnutím na číslici ji označíš jako povinnou (modře) nebo vyloučenou (přeškrtnutě).</p>
        <ul class="calc-list" aria-live="polite">
          {combos.length === 0 && <li class="muted">Žádná kombinace neexistuje.</li>}
          {combos.map((c) => (
            <li class={c.possible ? '' : 'impossible'}>
              {c.digits.map((d) => (
                <span class={common & bit(d) && c.possible ? 'must' : ''}>{d}</span>
              ))}
            </li>
          ))}
        </ul>
        <p class="calc-summary">
          Možné kombinace: <strong>{possibleCount}</strong>
          {possibleCount > 0 && (
            <>
              {' '}
              · Použitelné číslice: <strong>{digits(union)}</strong>
              {common ? (
                <>
                  {' '}
                  · Vždy obsaženo: <strong>{digits(common)}</strong>
                </>
              ) : null}
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function digits(mask: number): string {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & bit(d)) out.push(d);
  return out.join(', ');
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <span class="stepper">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Méně">
        −
      </button>
      <output>{value}</output>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Více">
        +
      </button>
    </span>
  );
}
