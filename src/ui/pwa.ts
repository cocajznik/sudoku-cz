import { signal } from '@preact/signals';
import { showToast } from './state';

/** Je stažená nová verze aplikace a čeká na aktivaci. */
export const updateReady = signal(false);
let doUpdate: ((reload?: boolean) => Promise<void>) | null = null;

/** Registrace service workeru (jen v produkčním buildu). */
export async function initPwa(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const { registerSW } = await import('virtual:pwa-register');
  doUpdate = registerSW({
    onNeedRefresh() {
      updateReady.value = true;
    },
    onOfflineReady() {
      showToast('Aplikace je připravená i pro hraní offline');
    },
    onRegisteredSW(_url, reg) {
      // Při návratu do aplikace zkontrolovat, jestli nevyšla nová verze.
      if (!reg) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
      });
    },
  });
}

export function applyUpdate(): void {
  updateReady.value = false;
  if (doUpdate) void doUpdate(true);
  else location.reload();
}

export function dismissUpdate(): void {
  updateReady.value = false;
}
