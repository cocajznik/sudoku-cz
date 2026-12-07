import { IdbStorage, openDb } from './idb';
import { LocalStorageBackend, MemoryKeyValue } from './local';
import type { AppStorage } from './types';

/**
 * Otevře úložiště: IndexedDB → localStorage → paměť (data se pak neuloží, ale aplikace funguje).
 */
export async function openStorage(
  opts: { indexedDB?: IDBFactory | null; localStorage?: Storage | null } = {},
): Promise<AppStorage> {
  const factory = opts.indexedDB === undefined ? globalThis.indexedDB : opts.indexedDB;
  if (factory) {
    try {
      return new IdbStorage(await openDb(factory));
    } catch (e) {
      console.warn('IndexedDB není dostupná, používám localStorage', e);
    }
  }
  const ls = opts.localStorage === undefined ? safeLocalStorage() : opts.localStorage;
  if (ls) return new LocalStorageBackend(ls);
  return new LocalStorageBackend(new MemoryKeyValue(), 'memory');
}

function safeLocalStorage(): Storage | null {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    const k = '__sudoku_test__';
    ls.setItem(k, '1');
    ls.removeItem(k);
    return ls;
  } catch {
    return null;
  }
}

/** Požádá prohlížeč o trvalé úložiště (Safari ho reálně uděluje hlavně aplikaci na ploše). */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export type { AppStorage } from './types';
