import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BackupError, backupFileName, exportBackup, importBackup } from '../../storage/backup';
import { requestPersistence } from '../../storage/repo';
import type { ErrorCheckMode, Settings, ThemeMode } from '../../storage/schema';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { formatDate } from '../i18n';
import { getStorage, initState, navigate, settings, showToast, storage, updateSettings } from '../state';

export const isStandalone = (): boolean =>
  (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function Toggle({ label, desc, value, onChange }: { label: string; desc?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="row toggle-row">
      <span class="row-text">
        <span>{label}</span>
        {desc && <small>{desc}</small>}
      </span>
      <input type="checkbox" role="switch" class="switch" checked={value} onChange={(e) => onChange(e.currentTarget.checked)} />
    </label>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div class="row column">
      <span>{label}</span>
      <div class="segmented small" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button role="radio" aria-checked={value === v} class={value === v ? 'on' : ''} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Group({ title, children, footer }: { title: string; children: ComponentChildren; footer?: ComponentChildren }) {
  return (
    <section>
      <h2 class="section-title">{title}</h2>
      <div class="card">{children}</div>
      {footer && <p class="section-footer">{footer}</p>}
    </section>
  );
}

export function SettingsScreen() {
  const s = settings.value;
  const set = (patch: Partial<Settings>) => void updateSettings(patch);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pendingImport, setPendingImport] = useState<unknown>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const standalone = isStandalone();

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);

  const doExport = async () => {
    const data = await exportBackup(getStorage());
    const json = JSON.stringify(data);
    const name = backupFileName();
    const file = new File([json], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    try {
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: 'Záloha Sudoku' });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      await updateSettings({ lastBackupAt: Date.now() });
      showToast(`Záloha připravena (${data.games.length} her, ${data.completed.length} výsledků).`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') showToast('Export se nezdařil.');
    }
  };

  const onFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      setPendingImport(JSON.parse(await f.text()));
    } catch {
      showToast('Soubor nelze přečíst – není to platný JSON.');
    }
  };

  const doImport = async (mode: 'merge' | 'replace') => {
    const data = pendingImport;
    setPendingImport(null);
    try {
      const r = await importBackup(getStorage(), data, mode);
      await initState();
      showToast(`Obnoveno: ${r.games} her, ${r.completed} výsledků.`);
    } catch (e) {
      showToast(e instanceof BackupError ? e.message : 'Import se nezdařil.');
    }
  };

  const wipe = async () => {
    setConfirmWipe(false);
    await getStorage().clearAll();
    await initState();
    showToast('Všechna data byla smazána.');
  };

  const askPersist = async () => {
    const r = await requestPersistence();
    setPersisted(r);
    showToast(r ? 'Prohlížeč přislíbil trvalé uložení dat.' : 'Prohlížeč trvalé uložení zatím neudělil.');
  };

  return (
    <div class="screen list-screen">
      <header class="nav">
        <button class="nav-back" onClick={() => navigate('')}>
          <Icon name="back" /> Hry
        </button>
        <h1 class="nav-title">Nastavení</h1>
        <span class="nav-spacer" />
      </header>
      <main class="scroll">
        <Group title="Vzhled">
          <Segmented<ThemeMode>
            label="Motiv"
            value={s.theme}
            options={[
              ['system', 'Podle systému'],
              ['light', 'Světlý'],
              ['dark', 'Tmavý'],
            ]}
            onChange={(theme) => set({ theme })}
          />
        </Group>

        <Group title="Hra">
          <Segmented<ErrorCheckMode>
            label="Kontrola chyb"
            value={s.errorCheck}
            options={[
              ['immediate', 'Ihned'],
              ['end', 'Na konci'],
              ['off', 'Vypnuto'],
            ]}
            onChange={(errorCheck) => set({ errorCheck })}
          />
          <Toggle
            label="Počet zbývajících číslic"
            desc="Na číselníku ukazuje, kolikrát číslice ještě chybí."
            value={s.showRemainingCounts}
            onChange={(v) => set({ showRemainingCounts: v })}
          />
          <Toggle
            label="Automatické poznámky"
            desc="Nová hra začne s vyplněnými kandidáty."
            value={s.autoNotes}
            onChange={(v) => set({ autoNotes: v })}
          />
          <Toggle
            label="Mazat poznámky automaticky"
            desc="Po vložení čísla zmizí kandidát z řádku, sloupce, bloku i klece."
            value={s.autoRemoveNotes}
            onChange={(v) => set({ autoRemoveNotes: v })}
          />
          <Toggle label="Zvýraznit konflikty" value={s.highlightConflicts} onChange={(v) => set({ highlightConflicts: v })} />
          <Toggle label="Zvýraznit stejná čísla" value={s.highlightSameDigits} onChange={(v) => set({ highlightSameDigits: v })} />
          <Toggle
            label="Zvýraznit řádek, sloupec a blok"
            desc="Po klepnutí na buňku se podbarví její řádek, sloupec a blok 3×3."
            value={s.highlightPeers}
            onChange={(v) => set({ highlightPeers: v })}
          />
          <Toggle
            label="Zvýraznit klec (killer)"
            desc="Podbarví celou klec vybrané buňky. Obrys klece se zvýrazní vždy."
            value={s.highlightCage}
            onChange={(v) => set({ highlightCage: v })}
          />
        </Group>

        <Group
          title="Data a záloha"
          footer={
            <>
              Safari může data webových stránek smazat, pokud aplikaci několik dní nepoužíváš. Aplikace přidaná na plochu
              (Sdílet → Přidat na plochu) je chráněná lépe, ale pravidelná záloha je nejjistější.
            </>
          }
        >
          <div class="row">
            <span>Poslední záloha</span>
            <span class="muted">{s.lastBackupAt ? formatDate(s.lastBackupAt) : 'nikdy'}</span>
          </div>
          <button class="row-link" onClick={doExport}>
            <span>Exportovat zálohu (JSON)</span>
            <Icon name="chevron" size={16} />
          </button>
          <button class="row-link" onClick={() => fileRef.current?.click()}>
            <span>Obnovit ze zálohy…</span>
            <Icon name="chevron" size={16} />
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
          <div class="row">
            <span>Trvalé úložiště</span>
            <span class="muted">{persisted === true ? 'uděleno' : persisted === false ? 'neuděleno' : 'nezjištěno'}</span>
          </div>
          {persisted !== true && (
            <button class="row-link" onClick={askPersist}>
              <span>Požádat o trvalé uložení</span>
              <Icon name="chevron" size={16} />
            </button>
          )}
          <div class="row">
            <span>Režim aplikace</span>
            <span class="muted">{standalone ? 'na ploše' : 'v prohlížeči'}</span>
          </div>
          <div class="row">
            <span>Úložiště</span>
            <span class="muted">
              {storage.value?.backend === 'indexeddb'
                ? 'IndexedDB'
                : storage.value?.backend === 'localstorage'
                  ? 'localStorage'
                  : 'jen v paměti'}
            </span>
          </div>
        </Group>

        <Group title="Smazání">
          <button class="row-link danger" onClick={() => setConfirmWipe(true)}>
            <span>Smazat všechna data</span>
          </button>
        </Group>

        <p class="about">
          Sudoku · verze {__APP_VERSION__}
          <br />
          Klávesnice: šipky, 1–9, Backspace, N = poznámky, Shift+číslo = poznámka, H = nápověda, P = pauza, ⌘Z / ⌘⇧Z.
        </p>
      </main>

      {pendingImport !== null && (
        <Dialog
          title="Obnovit ze zálohy?"
          onClose={() => setPendingImport(null)}
          actions={[
            { label: 'Sloučit s aktuálními daty', onClick: () => doImport('merge') },
            { label: 'Nahradit vše', style: 'destructive', onClick: () => doImport('replace') },
            { label: 'Zrušit', style: 'cancel', onClick: () => setPendingImport(null) },
          ]}
        >
          Sloučení zachová současné hry (u stejné hry ponechá novější verzi). Nahrazení nejdřív smaže všechna data v aplikaci.
        </Dialog>
      )}
      {confirmWipe && (
        <Dialog
          title="Smazat všechna data?"
          onClose={() => setConfirmWipe(false)}
          actions={[
            { label: 'Zrušit', style: 'cancel', onClick: () => setConfirmWipe(false) },
            { label: 'Smazat', style: 'destructive', onClick: wipe },
          ]}
        >
          Smažou se všechny rozehrané hry, statistiky i nastavení. Tuto akci nelze vrátit – pokud si nejsi jistý, nejdřív
          exportuj zálohu.
        </Dialog>
      )}
    </div>
  );
}
