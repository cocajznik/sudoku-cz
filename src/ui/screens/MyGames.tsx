import { useEffect, useState } from 'preact/hooks';
import type { CompletedRecord, GameSummary } from '../../storage/schema';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { MiniPreview } from '../components/MiniPreview';
import { DIFFICULTY_LABEL, KIND_LABEL, formatDate, formatTime, plural } from '../i18n';
import { getStorage, navigate, showToast } from '../state';

export function MyGamesScreen() {
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [completed, setCompleted] = useState<CompletedRecord[]>([]);
  const [toDelete, setToDelete] = useState<GameSummary | null>(null);

  const load = async () => {
    const s = getStorage();
    setGames(await s.listSummaries());
    setCompleted(await s.listCompleted());
  };
  useEffect(() => {
    void load();
  }, []);

  const confirmDelete = async () => {
    if (!toDelete) return;
    await getStorage().deleteGame(toDelete.id);
    setToDelete(null);
    showToast('Hra byla smazána.');
    void load();
  };

  const recent = [...completed].sort((a, b) => b.completedAt - a.completedAt).slice(0, 5);

  return (
    <div class="screen list-screen">
      <header class="nav large">
        <h1>Moje hry</h1>
        <div class="nav-actions">
          <button class="icon-btn" onClick={() => navigate('statistiky')} aria-label="Statistiky">
            <Icon name="chart" />
          </button>
          <button class="icon-btn" onClick={() => navigate('nastaveni')} aria-label="Nastavení">
            <Icon name="gear" />
          </button>
        </div>
      </header>
      <main class="scroll">
        <button class="btn primary big new-game" onClick={() => navigate('nova')}>
          <Icon name="plus" /> Nová hra
        </button>

        <section aria-labelledby="h-playing">
          <h2 id="h-playing" class="section-title">
            Rozehrané {games && games.length > 0 && <span class="count">{games.length}</span>}
          </h2>
          {games === null ? null : games.length === 0 ? (
            <p class="empty-text">Zatím nemáš žádnou rozehranou hru.</p>
          ) : (
            <ul class="game-list">
              {games.map((g) => (
                <li class="game-card">
                  <button
                    class="game-card-main"
                    onClick={() => navigate(`hra/${g.id}`)}
                    aria-label={`Pokračovat: ${KIND_LABEL[g.kind]}, ${DIFFICULTY_LABEL[g.difficulty]}, vyplněno ${g.filledPercent} %`}
                  >
                    <MiniPreview givens={g.givens} values={g.values} cages={g.cages} />
                    <div class="game-card-info">
                      <div class="game-card-title">
                        <span class={`kind-tag ${g.kind}`}>{KIND_LABEL[g.kind]}</span>
                        <strong>{DIFFICULTY_LABEL[g.difficulty]}</strong>
                      </div>
                      <div class="progress" aria-hidden="true">
                        <span style={{ width: `${g.filledPercent}%` }} />
                      </div>
                      <div class="game-card-meta">
                        <span>{g.filledPercent} %</span>
                        <span>{formatTime(g.elapsedMs)}</span>
                        <span>{formatDate(g.updatedAt)}</span>
                      </div>
                    </div>
                    <Icon name="chevron" size={18} />
                  </button>
                  <button class="icon-btn danger" onClick={() => setToDelete(g)} aria-label="Smazat hru">
                    <Icon name="trash" size={20} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="h-done">
          <h2 id="h-done" class="section-title">Dokončené</h2>
          <div class="card">
            <button class="row-link" onClick={() => navigate('statistiky')}>
              <span>
                Vyřešeno celkem <strong>{plural(completed.length, 'hra', 'hry', 'her')}</strong>
              </span>
              <span class="muted">
                Statistiky <Icon name="chevron" size={16} />
              </span>
            </button>
            {recent.map((r) => (
              <div class="row">
                <span>
                  {KIND_LABEL[r.kind]} · {DIFFICULTY_LABEL[r.difficulty]}
                </span>
                <span class="muted">
                  {formatTime(r.timeMs)} · {formatDate(r.completedAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      {toDelete && (
        <Dialog
          title="Smazat hru?"
          onClose={() => setToDelete(null)}
          actions={[
            { label: 'Zrušit', style: 'cancel', onClick: () => setToDelete(null) },
            { label: 'Smazat', style: 'destructive', onClick: confirmDelete },
          ]}
        >
          {KIND_LABEL[toDelete.kind]} · {DIFFICULTY_LABEL[toDelete.difficulty]}, vyplněno {toDelete.filledPercent} %. Tuto akci
          nelze vrátit.
        </Dialog>
      )}
    </div>
  );
}
