import { effect, signal } from '@preact/signals';
import { openStorage, type AppStorage } from '../storage/repo';
import { DEFAULT_SETTINGS, type Settings } from '../storage/schema';

export const storage = signal<AppStorage | null>(null);
export const settings = signal<Settings>({ ...DEFAULT_SETTINGS });

export async function initState(): Promise<void> {
  const s = await openStorage();
  settings.value = await s.getSettings();
  storage.value = s;
}

export function getStorage(): AppStorage {
  if (!storage.value) throw new Error('Úložiště není připraveno');
  return storage.value;
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  settings.value = { ...settings.value, ...patch };
  await storage.value?.saveSettings(settings.value);
}

// ——— téma ———
const darkQuery = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;
export const systemDark = signal(darkQuery?.matches ?? false);
darkQuery?.addEventListener?.('change', (e) => (systemDark.value = e.matches));

effect(() => {
  if (typeof document === 'undefined') return;
  const mode = settings.value.theme;
  const root = document.documentElement;
  if (mode === 'system') delete root.dataset.theme;
  else root.dataset.theme = mode;
  const dark = mode === 'dark' || (mode === 'system' && systemDark.value);
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
});

// ——— směrování (hash) ———
export type Route =
  | { name: 'games' }
  | { name: 'new' }
  | { name: 'game'; id: string }
  | { name: 'stats' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  if (h.startsWith('hra/')) return { name: 'game', id: decodeURIComponent(h.slice(4)) };
  if (h === 'nova') return { name: 'new' };
  if (h === 'statistiky') return { name: 'stats' };
  if (h === 'nastaveni') return { name: 'settings' };
  return { name: 'games' };
}

export const route = signal<Route>(parseHash(typeof location !== 'undefined' ? location.hash : ''));
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => (route.value = parseHash(location.hash)));
}

export function navigate(path: string, replace = false): void {
  const target = '#/' + path;
  if (replace) {
    history.replaceState(null, '', target);
    route.value = parseHash(target);
  } else location.hash = target;
}

// ——— krátké oznámení ———
export const toast = signal<string | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function showToast(msg: string, ms = 2600): void {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), ms);
}

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
