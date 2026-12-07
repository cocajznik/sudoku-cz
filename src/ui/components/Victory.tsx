import type { Difficulty, GameKind } from '../../engine/types';
import { DIFFICULTY_LABEL, KIND_LONG, formatTime, plural } from '../i18n';
import { Icon } from './Icon';

export interface VictoryInfo {
  kind: GameKind;
  difficulty: Difficulty;
  timeMs: number;
  mistakes: number;
  hintsUsed: number;
  previousBestMs: number | null;
  solvedCount: number;
}

export function Victory({
  info,
  onNewGame,
  onHome,
}: {
  info: VictoryInfo;
  onNewGame: () => void;
  onHome: () => void;
}) {
  const record = info.previousBestMs === null || info.timeMs < info.previousBestMs;
  return (
    <div class="overlay victory-overlay">
      <div class="victory" role="dialog" aria-modal="true" aria-labelledby="victory-title">
        <div class="victory-badge">
          <Icon name="check" size={40} />
        </div>
        <h2 id="victory-title">Vyřešeno!</h2>
        <p class="victory-sub">
          {KIND_LONG[info.kind]} · {DIFFICULTY_LABEL[info.difficulty]}
        </p>
        <div class="victory-time">{formatTime(info.timeMs)}</div>
        {record && <div class="victory-record">{info.previousBestMs === null ? 'První vyřešená hra této úrovně' : 'Nový rekord!'}</div>}
        <dl class="victory-stats">
          <div>
            <dt>Chyby</dt>
            <dd>{info.mistakes}</dd>
          </div>
          <div>
            <dt>Nápovědy</dt>
            <dd>{info.hintsUsed}</dd>
          </div>
          <div>
            <dt>Nejlepší čas</dt>
            <dd>{formatTime(record ? info.timeMs : info.previousBestMs!)}</dd>
          </div>
          <div>
            <dt>Vyřešeno</dt>
            <dd>{plural(info.solvedCount, 'hra', 'hry', 'her')}</dd>
          </div>
        </dl>
        <div class="victory-actions">
          <button class="btn primary" onClick={onNewGame}>
            Nová hra ({DIFFICULTY_LABEL[info.difficulty]})
          </button>
          <button class="btn" onClick={onHome}>
            Moje hry
          </button>
        </div>
      </div>
    </div>
  );
}
