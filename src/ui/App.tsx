import { DIFFICULTY_LABEL, KIND_LONG } from './i18n';
import { generating } from './newGame';
import { GameScreen } from './screens/Game';
import { MyGamesScreen } from './screens/MyGames';
import { NewGameScreen } from './screens/NewGame';
import { SettingsScreen } from './screens/Settings';
import { StatsScreen } from './screens/Stats';
import { applyUpdate, dismissUpdate, updateReady } from './pwa';
import { route, storage, toast } from './state';

export function App() {
  if (!storage.value) return <div class="screen loading" aria-busy="true" />;
  const r = route.value;
  const gen = generating.value;
  let screen;
  switch (r.name) {
    case 'game':
      screen = <GameScreen key={r.id} id={r.id} />;
      break;
    case 'new':
      screen = <NewGameScreen />;
      break;
    case 'stats':
      screen = <StatsScreen />;
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    default:
      screen = <MyGamesScreen />;
  }
  return (
    <>
      {screen}
      {gen && (
        <div class="overlay generating" role="status" aria-live="polite">
          <div class="gen-card">
            <div class="spinner" aria-hidden="true" />
            <p>
              Připravuji hádanku
              <br />
              <small>
                {KIND_LONG[gen.kind]} · {DIFFICULTY_LABEL[gen.difficulty]}
              </small>
            </p>
          </div>
        </div>
      )}
      {updateReady.value && (
        <div class="update-banner" role="alert">
          <span>Je k dispozici nová verze.</span>
          <button class="btn small" onClick={dismissUpdate}>
            Později
          </button>
          <button class="btn small primary" onClick={applyUpdate}>
            Aktualizovat
          </button>
        </div>
      )}
      {toast.value && (
        <div class="toast" role="status">
          {toast.value}
        </div>
      )}
    </>
  );
}
