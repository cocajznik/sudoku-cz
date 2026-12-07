import { useState } from 'preact/hooks';
import { CLASSIC_DIFFICULTIES, KILLER_DIFFICULTIES, type GameKind } from '../../engine/types';
import { Icon } from '../components/Icon';
import { DIFFICULTY_DESC, DIFFICULTY_LABEL, KIND_LONG } from '../i18n';
import { startNewGame } from '../newGame';
import { navigate } from '../state';

const LAST_KIND_KEY = 'sudoku-cz:last-kind';

export function NewGameScreen() {
  const [kind, setKind] = useState<GameKind>(() => {
    try {
      return (localStorage.getItem(LAST_KIND_KEY) as GameKind) === 'killer' ? 'killer' : 'classic';
    } catch {
      return 'classic';
    }
  });
  const choose = (k: GameKind) => {
    setKind(k);
    try {
      localStorage.setItem(LAST_KIND_KEY, k);
    } catch {
      /* soukromý režim */
    }
  };
  const levels = kind === 'classic' ? CLASSIC_DIFFICULTIES : KILLER_DIFFICULTIES;

  return (
    <div class="screen list-screen">
      <header class="nav">
        <button class="nav-back" onClick={() => navigate('')}>
          <Icon name="back" /> Hry
        </button>
        <h1 class="nav-title">Nová hra</h1>
        <span class="nav-spacer" />
      </header>
      <main class="scroll">
        <div class="segmented" role="radiogroup" aria-label="Typ hry">
          {(['classic', 'killer'] as GameKind[]).map((k) => (
            <button role="radio" aria-checked={kind === k} class={kind === k ? 'on' : ''} onClick={() => choose(k)}>
              {KIND_LONG[k]}
            </button>
          ))}
        </div>
        <p class="hint-text">
          {kind === 'classic'
            ? 'Doplň čísla 1–9 tak, aby se neopakovala v žádném řádku, sloupci ani bloku 3×3.'
            : 'Navíc platí klece: součet čísel v kleci odpovídá číslu v jejím rohu a čísla se v ní neopakují.'}
        </p>
        <ul class="level-list">
          {levels.map((d, i) => (
            <li>
              <button class="level" onClick={() => startNewGame(kind, d)}>
                <span class="level-dots" aria-hidden="true">
                  {levels.map((_, j) => (
                    <i class={j <= i ? 'on' : ''} />
                  ))}
                </span>
                <span class="level-text">
                  <strong>{DIFFICULTY_LABEL[d]}</strong>
                  <small>{DIFFICULTY_DESC[kind][d]}</small>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
