import type { PersistStorage } from 'zustand/middleware';

// Browser storage can be blocked, become full, or become available again later.
function getStorage(scope: 'local' | 'session'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : scope === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function safeGetItem(key: string, scope: 'local' | 'session' = 'local'): string | null {
  try { return getStorage(scope)?.getItem(key) ?? null; } catch { return null; }
}

export function safeSetItem(key: string, value: string, scope: 'local' | 'session' = 'local'): void {
  try { getStorage(scope)?.setItem(key, value); } catch { /* In-memory state remains authoritative. */ }
}

export function safeRemoveItem(key: string, scope: 'local' | 'session' = 'local'): void {
  try { getStorage(scope)?.removeItem(key); } catch { /* Private-mode storage can reject deletion. */ }
}

export function safeReadJSON(key: string, scope: 'local' | 'session' = 'local'): unknown {
  const raw = safeGetItem(key, scope);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    safeRemoveItem(key, scope);
    return null;
  }
}

export const safeStorage: PersistStorage<any> = {
  getItem: (key) => {
    const data = safeReadJSON(key);
    if (data && typeof data === 'object' && 'state' in data) {
      return data as { state: any; version?: number };
    }
    return null;
  },
  setItem: (key, value) => {
    try { safeSetItem(key, JSON.stringify(value)); } catch { /* Nonserializable state is not persisted. */ }
  },
  removeItem: (key) => safeRemoveItem(key),
};
