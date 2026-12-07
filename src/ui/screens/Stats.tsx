import { useEffect, useState } from 'preact/hooks';
import { CLASSIC_DIFFICULTIES, KILLER_DIFFICULTIES, type GameKind } from '../../engine/types';
import { computeStats, statKey, type StatsTable } from '../../game/stats';
import { Icon } from '../components/Icon';
import { DIFFICULTY_LABEL, KIND_LONG, formatTime, plural } from '../i18n';
import { getStorage, navigate } from '../state';

export function StatsScreen() {
  const [stats, setStats] = useState<StatsTable | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    void getStorage()
      .listCompleted()
      .then((list) => {
        setStats(computeStats(list));
        setTotal(list.length);
      });
  }, []);

  const table = (kind: GameKind) => {
    const levels = kind === 'classic' ? CLASSIC_DIFFICULTIES : KILLER_DIFFICULTIES;
    return (
      <section>
        <h2 class="section-title">{KIND_LONG[kind]}</h2>
        <div class="card">
          <table class="stats-table">
            <thead>
              <tr>
                <th scope="col">Obtížnost</th>
                <th scope="col">Vyřešeno</th>
                <th scope="col">Nejlepší</th>
                <th scope="col">Průměr</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((d) => {
                const s = stats?.[statKey(kind, d)];
                return (
                  <tr>
                    <th scope="row">{DIFFICULTY_LABEL[d]}</th>
                    <td>{s?.count ?? 0}</td>
                    <td>{s?.bestMs != null ? formatTime(s.bestMs) : '–'}</td>
                    <td>{s?.avgMs != null ? formatTime(s.avgMs) : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  return (
    <div class="screen list-screen">
      <header class="nav">
        <button class="nav-back" onClick={() => navigate('')}>
          <Icon name="back" /> Hry
        </button>
        <h1 class="nav-title">Statistiky</h1>
        <span class="nav-spacer" />
      </header>
      <main class="scroll">
        <p class="stats-total">
          Celkem vyřešeno: <strong>{plural(total, 'hra', 'hry', 'her')}</strong>
        </p>
        {table('classic')}
        {table('killer')}
      </main>
    </div>
  );
}
