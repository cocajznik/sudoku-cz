# Sudoku

Klasické a killer sudoku pro Safari na iPhonu a iPadu. Celé v češtině, funguje offline
a jde nainstalovat na plochu jako aplikace (PWA).

- **Klasické 9×9:** Snadná, Střední, Těžká, Expert, Ďábelská.
- **Killer:** Snadná, Střední, Těžká, Expert.
- **Obtížnost** se určuje podle technik, které jsou k vyřešení potřeba, a podle počtu zadaných čísel;
  u killeru i podle množství vylučování. Každá hádanka má právě jedno řešení (ověřuje to řešič,
  který počítá do dvou).
- **Rozehrané hry** se ukládají po každém tahu do IndexedDB, i s historií tahů pro Zpět/Znovu.
  Hotové hry se počítají do statistik.
- **Záloha** do souboru JSON a obnovení ze zálohy (Nastavení).
- **Nápověda** vysvětlí další logický krok; u killeru je k dispozici kalkulačka součtů.

## Spuštění na počítači

Potřebuješ [Node.js](https://nodejs.org/) 20 nebo novější.

```powershell
npm install
npm run dev
```

Aplikace poběží na <http://localhost:5173>.

| Příkaz | Co dělá |
| --- | --- |
| `npm run dev` | vývojový server s automatickým obnovováním |
| `npm test` | testy (Vitest): řešič, jednoznačnost, generátory, hodnocení obtížnosti, úložiště, model hry |
| `npm run typecheck` | kontrola typů TypeScriptu |
| `npm run build` | produkční build do složky `dist/` (včetně service workeru) |
| `npm run preview` | spustí hotový build z `dist/` – tady jde vyzkoušet offline režim |
| `npm run gen:bank` | přegeneruje záložní banku hádanek (`src/data/bank.json`) |
| `npm run gen:icons` | přegeneruje ikony a spouštěcí obrazovky v `public/` |

## Vyzkoušení na iPhonu nebo iPadu přes Wi-Fi

1. Počítač a iPhone musí být ve stejné Wi-Fi síti.
2. Spusť server dostupný v síti:

   ```powershell
   npm run host
   ```

   (to je `vite --host`). Vite vypíše adresu typu `http://192.168.1.23:5173`.
3. Otevři tu adresu v Safari na iPhonu. Když se stránka nenačte, povol Node.js ve Windows
   firewallu pro soukromé sítě.

Přes obyčejné `http://` z jiného zařízení se nespustí service worker (Safari ho povolí jen
na HTTPS nebo `localhost`), takže offline režim a instalaci na plochu takhle nevyzkoušíš.
Samotná hra i ukládání fungují normálně. Offline režim si ověříš na nasazené verzi
(GitHub Pages běží na HTTPS) nebo na počítači přes `npm run build` a `npm run preview`.

## Nasazení na GitHub Pages

Build je statický a používá relativní cesty (`base: './'`), takže funguje na jakékoli adrese,
i v podsložce typu `https://uživatel.github.io/sudoku-cz/`.

V repozitáři je připravený workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
Při každém pushi do větve `main` spustí testy, sestaví aplikaci a nasadí ji. Stačí jednou zapnout:

1. Na GitHubu otevři repozitář → **Settings → Pages**.
2. V části **Build and deployment** nastav **Source: GitHub Actions**.
3. Pushni do `main` nebo spusť workflow ručně (záložka **Actions → Nasazení → Run workflow**).

> GitHub Pages pro **soukromý** repozitář vyžaduje placený účet (GitHub Pro).
> Zdarma to jde s veřejným repozitářem. Druhá možnost je soukromý repozitář nasazený přes
> Netlify nebo Cloudflare Pages: build příkaz `npm run build`, výstupní složka `dist`.

## Instalace na plochu (iPhone, iPad)

1. Otevři nasazenou adresu v Safari.
2. Klepni na **Sdílet** → **Přidat na plochu**.
3. Aplikace se pak otevírá na celou obrazovku, bez lišty Safari, a funguje i bez internetu.

Když vyjde nová verze, aplikace nabídne **Aktualizovat**. Rozehraná hra zůstane uložená.

### Data a zálohy

Safari může data webu smazat, pokud stránku delší dobu neotevřeš (u aplikace přidané na plochu
se to stává výrazně méně). Aplikace proto žádá o trvalé úložiště (`navigator.storage.persist()`)
a v **Nastavení** nabízí export zálohy do souboru JSON a její obnovení.

## Struktura projektu

```
src/
  engine/     logika sudoku: mřížka, řešič, techniky řešení, hodnocení, generátory, nápověda
  storage/    datový model, IndexedDB / localStorage, zálohy
  game/       model rozehrané hry (tahy, poznámky, Zpět/Znovu, kontrola chyb), statistiky
  worker/     Web Worker pro generování a nápovědu (+ záložní běh bez workeru)
  ui/         Preact komponenty, obrazovky, styly
  data/       záložní banka hádanek
scripts/      generování banky, ikon a spouštěcích obrazovek, měření výkonu
tests/        testy (Vitest)
docs/         ARCHITEKTURA.md – návrh a datový model
```

Podrobný popis návrhu je v [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).
