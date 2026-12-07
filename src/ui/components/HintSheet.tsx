import type { Hint } from '../../engine/hint';
import { Icon } from './Icon';

/** Spodní panel s vysvětlením další logické úvahy. */
export function HintSheet({
  hint,
  onApply,
  onReveal,
  onClose,
  onFixMistakes,
}: {
  hint: Hint;
  onApply: () => void;
  onReveal: () => void;
  onClose: () => void;
  onFixMistakes: () => void;
}) {
  let title = '';
  let body = null;
  let actions = null;
  if (hint.type === 'mistake') {
    title = 'Nejdřív oprav chybu';
    body = <p>{hint.explanation}</p>;
    actions = (
      <button class="btn primary" onClick={onFixMistakes}>
        Smazat chybná čísla
      </button>
    );
  } else if (hint.type === 'step') {
    title = hint.techniqueName;
    const p = hint.step.placements[0];
    // Klíčová úvaha = nejtěžší technika v řetězci (u killeru typicky kombinace klece / pravidlo 45).
    const key = hint.prerequisites.reduce<{ name: string; tier: number } | null>((best, s) => {
      const tier = s.tier;
      return !best || tier > best.tier ? { name: s.techniqueName, tier } : best;
    }, null);
    if (key && key.tier >= hint.tier && key.name !== hint.techniqueName) title = `${key.name} → ${hint.techniqueName}`;
    body = (
      <>
        {hint.prerequisites.length > 0 && (
          <details class="hint-pre" open={hint.prerequisites.length <= 3}>
            <summary>
              Nejdřív je potřeba vyloučit kandidáty ({hint.prerequisites.length}{' '}
              {hint.prerequisites.length === 1 ? 'krok' : hint.prerequisites.length < 5 ? 'kroky' : 'kroků'})
            </summary>
            <ol>
              {hint.prerequisites.map((s) => (
                <li>
                  <strong>{s.techniqueName}:</strong> {s.step.explanation}
                </li>
              ))}
            </ol>
          </details>
        )}
        <p>{hint.step.explanation}</p>
      </>
    );
    actions = (
      <button class="btn primary" onClick={onApply}>
        Vyplnit {p ? `číslo ${p.digit}` : ''}
      </button>
    );
  } else if (hint.type === 'reveal') {
    title = 'Odhalit buňku';
    body = (
      <p>
        Žádnou další úvahu z knihovny technik se nepodařilo najít. {hint.explanation}
      </p>
    );
    actions = (
      <button class="btn primary" onClick={onApply}>
        Vyplnit číslo {hint.digit}
      </button>
    );
  } else {
    title = 'Hotovo';
    body = <p>Mřížka je vyplněná.</p>;
  }
  return (
    <div class="sheet" role="dialog" aria-label={`Nápověda: ${title}`}>
      <div class="sheet-head">
        <span class="sheet-icon">
          <Icon name="bulb" size={20} />
        </span>
        <h2>{title}</h2>
        <button class="icon-btn" onClick={onClose} aria-label="Zavřít nápovědu">
          <Icon name="close" size={20} />
        </button>
      </div>
      <div class="sheet-body">{body}</div>
      <div class="sheet-actions">
        {actions}
        {hint.type === 'step' && (
          <button class="btn" onClick={onReveal}>
            Odhalit vybranou buňku
          </button>
        )}
      </div>
    </div>
  );
}
