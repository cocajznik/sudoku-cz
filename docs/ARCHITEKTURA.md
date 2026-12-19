# Sudoku – architektura a datový model (návrh, fáze 1)

## 1. Technologie a zdůvodnění

| Oblast | Volba | Proč |
|---|---|---|
| Build | **Vite 5 + TypeScript (strict)** | rychlý dev server, `vite --host` pro test na iPhonu, nativní podpora Web Workerů (`new Worker(new URL(...), {type:'module'})`) |
| UI | **Preact 10 + @preact/signals** (~6 kB gzip) | aplikace má 5 obrazovek (Moje hry, Hra, Nová hra, Statistiky, Nastavení) a modální okna; deklarativní komponenty výrazně zjednoduší kód oproti ručnímu DOMu. Signály umožní překreslit jen změněné buňky (81 buněk × poznámky), bez virtual-DOM diffu celé mřížky. Lit by vyžadoval Shadow DOM, který komplikuje globální téma a safe-area CSS. |
| Mřížka | **HTML (CSS Grid)**, ne canvas | přístupnost (VoiceOver, `aria-label` „Řádek 3, sloupec 5, 7“), ostré písmo při zvětšení, snadné CSS téma. Čárkované klece = absolutně pozicované SVG překrytí vypočítané z obrysu klece. |
| Úložiště | **IndexedDB** přes vlastní tenký wrapper (bez knihovny), fallback **localStorage** | žádná závislost, ~80 řádků |
| PWA | **vite-plugin-pwa** (Workbox, `generateSW`) | precache všech assetů → offline; manifest generován z konfigurace |
| Testy | **Vitest** + `fake-indexeddb` | stejné prostředí jako Vite, rychlé |

Žádné další runtime závislosti.

## 2. Struktura projektu

```
sudoku/
├─ index.html                  meta tagy iOS, viewport-fit=cover, apple-touch-icon, splash
├─ vite.config.ts              base: './' (GitHub Pages), PWA plugin
├─ public/icons/               ikony 180/192/512 + maskable, apple splash obrázky
├─ scripts/
│  ├─ gen-bank.ts              offline generátor záložní sady (Ďábelská, Killer Expert)
│  └─ gen-icons.ts             vygeneruje PNG ikony/splash ze SVG
├─ src/
│  ├─ main.tsx                 bootstrap, registrace SW, persist()
│  ├─ engine/                  ČISTÁ LOGIKA, bez DOM – běží v workeru i v testech
│  │  ├─ types.ts              Digit, CellIndex, Grid, Cage, Puzzle, Difficulty…
│  │  ├─ grid.ts               indexy, peers, jednotky (řádky/sloupce/bloky), bitmasky
│  │  ├─ rng.ts                seedovatelný PRNG (mulberry32) – reprodukovatelné hádanky
│  │  ├─ solver.ts             backtracking s bitmaskami + MRV, countSolutions(limit=2)
│  │  ├─ killer.ts             tabulka kombinací součtů, omezení klecí pro řešič
│  │  ├─ techniques/           logický řešič po technikách (každá = 1 soubor)
│  │  │  ├─ index.ts           pořadí technik, společné rozhraní Technique
│  │  │  ├─ singles.ts         naked single, hidden single
│  │  │  ├─ subsets.ts         naked/hidden pair, triple, quad
│  │  │  ├─ intersections.ts   pointing, box-line reduction
│  │  │  ├─ fish.ts            X-Wing, Swordfish, Jellyfish
│  │  │  ├─ wings.ts           XY-Wing, XYZ-Wing
│  │  │  ├─ chains.ts          Simple coloring / X-Chain (pro Ďábelskou)
│  │  │  └─ cages.ts           killer: kombinace součtů, pravidlo 45 (innies/outies), cage–unit interakce
│  │  ├─ rating.ts             logické řešení → skóre + nejtěžší technika → obtížnost
│  │  ├─ generator.ts          klasický generátor
│  │  ├─ killerGenerator.ts    killer generátor
│  │  └─ hint.ts               „další logický krok“ pro nápovědu
│  ├─ worker/
│  │  ├─ engine.worker.ts      přijímá zprávy, volá engine
│  │  ├─ protocol.ts           typy zpráv
│  │  └─ client.ts             Promise API nad workerem (+ timeout → záloha z banky)
│  ├─ data/
│  │  └─ bank.json             předgenerované hádanky (lazy import, jen když je potřeba)
│  ├─ storage/
│  │  ├─ schema.ts             SavedGame, CompletedRecord, Settings, Backup + verze
│  │  ├─ idb.ts                wrapper IndexedDB
│  │  ├─ local.ts              fallback localStorage
│  │  ├─ repo.ts               GamesRepo / StatsRepo / SettingsRepo (volí backend)
│  │  ├─ serialize.ts          kompaktní (de)serializace, migrace schématu
│  │  └─ backup.ts             export/import JSON, validace
│  ├─ game/                    stav rozehrané hry (UI-agnostický, testovatelný)
│  │  ├─ state.ts              signály: values, notes, selection, mode…
│  │  ├─ actions.ts            setValue, toggleNote, erase, undo, redo, hint
│  │  ├─ history.ts            undo/redo zásobník
│  │  ├─ timer.ts              čas, pauza, visibilitychange
│  │  └─ validation.ts         konflikty, chyby podle nastavení
│  └─ ui/
│     ├─ App.tsx               jednoduchý router (hash: #/, #/hra/:id, #/nova, #/statistiky, #/nastaveni)
│     ├─ screens/              MyGames, NewGame, Game, Stats, Settings, Victory
│     ├─ components/           Board, Cell, CageOverlay, NumberPad, Toolbar, Timer,
│     │                        MiniPreview, ConfirmDialog, CageCalculator, HintPanel
│     ├─ keyboard.ts           hardwarová klávesnice iPadu
│     ├─ i18n.ts               všechny české texty na jednom místě
│     └─ styles/               tokens.css (barvy, light/dark), layout.css, board.css
├─ tests/                      *.test.ts (Vitest)
└─ README.md
```

Pravidlo závislostí: `ui → game → engine`, `ui → storage`, `ui → worker/client → (worker) → engine`.
`engine/` nezávisí na ničem jiném (testovatelné, spustitelné v workeru i v Node skriptu).

## 3. Engine

### Reprezentace
- Mřížka = `Uint8Array(81)`, 0 = prázdné, index `i = r*9 + c`.
- Kandidáti = `Uint16Array(81)`, bit `1 << (d-1)`; `popcount` a „nejnižší bit“ přes předpočítané tabulky (512 položek).
- Předpočítané: `ROW[i]`, `COL[i]`, `BOX[i]`, `UNITS[27][9]`, `PEERS[i][20]`.

### Řešič (`solver.ts`)
- Bitmaskový backtracking: v každém kroku propagace naked/hidden singles, pak větvení na buňce s nejmenším počtem kandidátů (MRV), číslice v (volitelně) náhodném pořadí.
- `solve(grid, cages?)`, `countSolutions(grid, cages?, limit = 2)` – zastaví na 2.
- Killer: navíc pro každou klec maska povolených číslic = sjednocení kombinací (s ohledem na už umístěná čísla a zbývající součet); prořezávání podle min/max dosažitelného součtu.

### Logický řešič a hodnocení (`techniques/`, `rating.ts`)
```ts
interface Technique {
  id: TechniqueId;            // 'naked-single', 'x-wing', 'cage-combination', 'rule-of-45'…
  nameCs: string;             // „Skrytá jednička“, „X-Wing“, „Pravidlo 45“…
  tier: 1 | 2 | 3 | 4 | 5;
  cost: number;               // body za první / každé další použití
  find(state: LogicState): Step | null;
}
interface Step {
  technique: TechniqueId;
  placements: { cell: number; digit: number }[];
  eliminations: { cell: number; digits: number /*maska*/ }[];
  focusCells: number[];       // buňky, které technika „používá“ (zvýraznit v nápovědě)
  explanationCs: string;      // „V řádku 4 může být 7 jen v buňce R4S6.“
}
```
Opakovaně se aplikuje nejlevnější technika, která najde krok. Výsledek:
`Rating { solvedLogically, maxTier, hardest: TechniqueId, score, steps }`.

Obtížnost určuje **nejtěžší potřebná technika** (její cena `cost` v `TECHNIQUES`, rozmezí
`COST_RANGE` v `rating.ts`) a počet zadaných čísel. Stupnice je záměrně mírnější než u běžných
aplikací (podle zpětné vazby z hraní) a žádná úroveň nevyžaduje zkoušení.

| Obtížnost (klasické) | Nejtěžší potřebná technika | Zadaných čísel |
|---|---|---|
| Snadná | skrytá jednička | 44–50 |
| Střední | skrytá jednička, nejvýš jediný kandidát | 36–40 |
| Těžká | jediný kandidát, ukazující skupiny, redukce blok–řada | 30–34 |
| Expert | + nahé/skryté dvojice (aspoň ukazující skupina) | 27–31 |
| Ďábelská | trojice, čtveřice, X-Wing | minimální (~27) |

U killeru rozhoduje hlavně **množství vylučování**. Generátor proto hlídá `longestRun`, nejdelší řadu
vylučovacích kroků mezi dvěma doplněnými čísly. Když je moc dlouhá, prozradí číslo, které by se našlo
až po ní (`KILLER_PROFILES` v `killerGenerator.ts`).

| Obtížnost (killer) | Velikost klecí | Předvyplněno (nejvýš) | Nejdelší řada vylučování | Nejtěžší potřebná technika |
|---|---|---|---|---|
| Snadná | 2–3 | 22–26 (34) | 2 | kombinace klecí |
| Střední | 2–3 | 13–17 (26) | 4 | + ukazující skupiny |
| Těžká | 2–4 | 6–9 (18) | 8 | + nahé dvojice, klec a jednotka |
| Expert | 2–4 | 0–3 (12) | 14 | pravidlo 45, skryté dvojice |

Přehled skutečně generovaných hádanek vypíše `npx tsx scripts/difficulty-report.ts`.

### Generátor – klasický
1. Náhodné plné řešení (řešič s náhodným pořadím číslic na prázdné mřížce).
2. Odebírání čísel v náhodném (symetrickém) pořadí; po každém odebrání `countSolutions(limit 2) === 1`, jinak vrátit.
3. Ohodnotit; pokud cílová obtížnost nesedí: pokud je moc lehká → pokračovat v odebírání, moc těžká → zkusit znovu s jiným seedem. Limit času/pokusů.
4. Pro **Ďábelskou** (vzácné náhodně) → když se nepodaří do ~2,5 s, vezme se hádanka z `bank.json` a náhodně se **transformuje** (permutace číslic, řádků v pásu, pásů, transpozice) → z jedné předgenerované hádanky vznikají tisíce různě vypadajících se zachovanou obtížností a jednoznačností.

### Generátor – killer
1. Plné řešení.
2. Rozdělení na souvislé klece: náhodný „růst“ klecí z neobsazených buněk do sousedů (4-okolí), velikost dle rozdělení podle obtížnosti, v kleci se číslice nesmí opakovat.
3. Součty → `countSolutions(prázdná mřížka + klece, limit 2)`.
4. Není-li jednoznačná: najdi dvě řešení, buňku, kde se liší → rozděl/slij klec obsahující tuto buňku (případně přidej zadané číslo), opakuj (max N iterací, pak nový pokus).
5. Ohodnocení logickým řešičem s technikami klecí; nesedí → nový pokus.
6. Expert: záloha z banky + transformace (u killeru jen permutace, které zachovávají klece: transpozice, zrcadlení, rotace, a přejmenování číslic **nelze** – změnilo by součty; proto banka killer-expert obsahuje víc položek, ~200).

Cíl: Snadná–Těžká < 1 s na iPhonu, Expert/Ďábelská < 3 s (jinak banka). Worker posílá `progress`, UI zobrazí „Generuji hádanku…“.

### Nápověda (`hint.ts`)
Ze **současného stavu hráče** (vyplněná čísla; poznámky ignoruje a počítá vlastní kandidáty) najde nejlevnější logický krok → `Step`. UI zobrazí název techniky, vysvětlení česky, zvýrazní `focusCells` a cílové buňky. Druhé klepnutí na „Ukázat“ krok aplikuje. Pokud hráč má chybu (číslo neodpovídá řešení), nápověda nejdřív upozorní na chybnou buňku. Alternativa „Odhalit buňku“ vyplní vybranou buňku správným číslem. Obojí zvyšuje `hintsUsed`.

### Kalkulačka kombinací (`killer.ts`)
`combinations(size, sum, { exclude?: mask, mustInclude?: mask })` → seznam kombinací; v UI pro vybranou klec předvyplní velikost, součet, už umístěná čísla v kleci (musí být obsažena) a čísla vyloučená (již v řádku/sloupci/bloku všech buněk klece). Kombinace nevyhovující se zobrazí přeškrtnutě.

## 4. Protokol Web Workeru (`worker/protocol.ts`)

```ts
type WorkerRequest =
  | { id: number; type: 'generate'; kind: GameKind; difficulty: Difficulty; seed?: number }
  | { id: number; type: 'hint'; puzzle: Puzzle; values: string }
  | { id: number; type: 'rate'; puzzle: Puzzle };

type WorkerResponse =
  | { id: number; type: 'progress'; attempt: number }
  | { id: number; type: 'result'; payload: Puzzle | Step | Rating | null }
  | { id: number; type: 'error'; message: string };
```
`client.ts` vystavuje `generate(kind, diff): Promise<Puzzle>` s fallbackem na banku po 3 s.

## 5. Datový model (uložená hra)

```ts
export type GameKind = 'classic' | 'killer';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'diabolic'; // killer bez 'diabolic'

/** Řetězec 81 znaků '0'–'9' (0 = prázdné). Kompaktní, čitelný v JSON záloze. */
export type GridString = string;

export interface Cage {
  cells: number[];   // indexy 0–80, seřazené; první = levý horní roh (tam se kreslí součet)
  sum: number;
}

export interface Puzzle {
  id: string;                  // hash givens+cages – detekce duplicit
  kind: GameKind;
  difficulty: Difficulty;
  givens: GridString;          // zadaná čísla
  solution: GridString;
  cages?: Cage[];              // jen killer
  rating: { score: number; hardest: string; maxTier: number };
  source: 'generated' | 'bank';
  seed?: number;
}

/** Jedna změna buňky; tah může změnit víc buněk (auto-odstranění poznámek). */
export interface CellChange {
  cell: number;
  v0: number; v1: number;      // hodnota před/po
  n0: number; n1: number;      // maska poznámek před/po (9 bitů)
}
export interface Move {
  kind: 'value' | 'note' | 'erase' | 'hint' | 'autonotes';
  changes: CellChange[];
}

export interface SavedGame {
  schema: 1;
  id: string;                  // crypto.randomUUID()
  puzzle: Puzzle;
  values: GridString;          // aktuální stav (včetně givens)
  notes: number[];             // 81 bitmasek poznámek
  history: Move[];             // celá historie tahů
  historyIndex: number;        // ukazatel pro redo (history.length = žádné redo)
  elapsedMs: number;           // čistý čas hraní (bez pauz)
  mistakes: number;
  hintsUsed: number;
  status: 'playing' | 'completed';
  createdAt: number;           // epoch ms
  updatedAt: number;
  completedAt?: number;
}

/** Odvozené pro seznam „Moje hry“ – ukládá se zvlášť, aby se seznam načetl bez parsování historie. */
export interface GameSummary {
  id: string; kind: GameKind; difficulty: Difficulty;
  givens: GridString; values: GridString;   // pro náhled mřížky
  cages?: Cage[];                           // pro náhled killeru
  filledPercent: number; elapsedMs: number; updatedAt: number;
}

export interface CompletedRecord {
  id: string; kind: GameKind; difficulty: Difficulty;
  timeMs: number; mistakes: number; hintsUsed: number; completedAt: number;
}

export interface Settings {
  schema: 1;
  errorCheck: 'immediate' | 'end' | 'off';
  showRemainingCounts: boolean;
  autoNotes: boolean;                 // automatické vyplnění kandidátů na začátku
  autoRemoveNotes: boolean;           // odstranění kandidátu po vložení čísla
  highlightConflicts: boolean;
  highlightSameDigits: boolean;
  theme: 'system' | 'light' | 'dark';
  lastBackupAt?: number;              // pro připomenutí zálohy
}

export interface BackupFile {
  app: 'sudoku-cz'; format: 1; exportedAt: string;
  settings: Settings;
  games: SavedGame[];
  completed: CompletedRecord[];
}
```

Velikost: jedna hra ≈ 1–3 kB + ~60 B/tah → i se stovkami tahů pod 30 kB.

## 6. Úložiště

- **IndexedDB** `sudoku-db` v1, object stores:
  - `games` (keyPath `id`) – `SavedGame`
  - `summaries` (keyPath `id`, index `updatedAt`) – `GameSummary`
  - `completed` (keyPath `id`, index `[kind, difficulty]`) – `CompletedRecord`
  - `meta` (keyPath `key`) – `settings`, `schemaVersion`
- Ukládání po každém tahu: jedna transakce `games + summaries` (atomicky), debounce 150 ms + okamžité uložení na `visibilitychange: hidden` a `pagehide`.
- **Fallback** (IndexedDB nedostupná – starší Safari v soukromém režimu): `localStorage` klíče `sudoku:game:<id>`, `sudoku:summaries`, `sudoku:completed`, `sudoku:settings`. Stejné rozhraní `Repo`.
- Migrace: pole `schema` v každém záznamu; `serialize.ts` obsahuje `migrate(obj)`.
- Statistiky (nejlepší čas, průměr, počet vyřešených podle typu × obtížnosti) se počítají z `completed` za běhu.
- Při startu `navigator.storage.persist()` (jen ve standalone PWA, kde to Safari reálně uděluje); v Nastavení upozornění, že Safari smaže data webu po ~7 dnech nepoužívání (mimo aplikaci na ploše), + tlačítka Export / Import a datum poslední zálohy.

## 7. UI a layout (stručně)

- Obrazovky: **Moje hry** (karty s mini-náhledem SVG, %, čas, datum; „Pokračovat“, „Smazat“; sekce „Dokončené“ a odkaz na statistiky) → **Nová hra** (typ + obtížnost) → **Hra** → **Vítězství**.
- Layout přes CSS container queries / media queries podle poměru stran okna (ne podle zařízení) → automaticky funguje Split View, Stage Manager i otočení:
  - úzké/vysoké okno: mřížka nahoře, panel nástrojů + číselník 1–9 (jeden řádek 9 tlačítek, nebo 3×3 pokud je místo) dole;
  - široké okno: mřížka vlevo, ovládání (číselník 3×3, nástroje, časovač) vpravo.
  - Velikost mřížky `min(100vw - safe-area, výška - ovládání)`, `aspect-ratio: 1`.
- Barvy jako CSS proměnné, `prefers-color-scheme` + `data-theme` pro ruční přepínač; klece s 4–6 jemnými tóny (barvení grafu klecí tak, aby sousední klece neměly stejnou barvu).
- Zadaná čísla: plná barva textu, tučně; hráčova: systémová modrá; chyby: červená.
- Vizuální odezva místo haptiky: krátké „zmáčknutí“ tlačítka (scale 0.94), záblesk buňky; vypnuto při `prefers-reduced-motion`.

## 8. Testy (Vitest)

- `solver.test.ts` – vyřeší známé hádanky, `countSolutions` vrací 0/1/2 správně, killer řešič.
- `uniqueness.test.ts` – vygenerované hádanky mají právě 1 řešení, řešení odpovídá `puzzle.solution`.
- `generator.test.ts` – klasický i killer pro každou obtížnost: platnost, jednoznačnost, klece souvislé, bez opakování číslic, součty sedí, splnění cílové obtížnosti; čas.
- `techniques.test.ts` – každá technika na ručně připravené pozici najde očekávaný krok.
- `rating.test.ts` – známé hádanky jsou zařazeny do očekávané úrovně.
- `transform.test.ts` – transformace zachová jednoznačnost.
- `storage.test.ts` – uložení/načtení/smazání hry, summaries, fallback localStorage, export→import round-trip, migrace (s `fake-indexeddb`).
- `game.test.ts` – undo/redo, auto-odstranění poznámek, počítání chyb.

## 9. Fáze implementace

1. ✅ Architektura a datový model (tento dokument)
2. Engine (grid, solver, techniky, rating, oba generátory, nápověda, kombinace) + testy + banka hádanek
3. Storage + herní stav + UI pro klasické sudoku
4. Killer (overlay klecí, kalkulačka, nápověda technik klecí)
5. PWA (manifest, ikony, splash, SW, offline, persist) a doladění iOS, README
