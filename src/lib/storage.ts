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

/** Keys written by the first Android build, before the store was versioned. */
export const LEGACY_STORAGE_KEYS = {
  notes: ['handbook.notesByTopic'],
  bookmarks: ['handbook.bookmarks'],
} as const;

export function readStore<T>(key: string, fallback: T, legacyKeys: readonly string[] = []): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw) return JSON.parse(raw) as T;
    for (const legacy of legacyKeys) {
      const previous = window.localStorage.getItem(legacy);
      if (previous) return JSON.parse(previous) as T;
    }
    return fallback;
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
