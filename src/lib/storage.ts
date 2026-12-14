/**
 * Local persistence for user-authored data (notes, bookmarks).
 *
 * Everything the reader creates lives in their own browser: there is no
 * account, no server and no database, so localStorage is the whole store. Keys
 * are namespaced and versioned so a future data shape can be migrated rather
 * than silently misread.
 */

const PREFIX = 'handbook.v1.';

export const STORAGE_KEYS = {
  notes: 'notes',
  bookmarks: 'bookmarks',
} as const;

export function readStore<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStore<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage disabled (private mode): notes stay in memory
    // for this session instead of breaking the page.
  }
}
