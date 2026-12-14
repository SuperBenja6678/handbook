'use client';

import { useEffect, useRef, useState } from 'react';
import { readStore, writeStore } from '@/lib/storage';

/**
 * useState that survives a reload by mirroring the value into localStorage.
 *
 * Writes are debounced so typing in the notes pane does not hit storage on
 * every keystroke. Until hydration runs, the initial value renders — the same
 * markup server and client produce, so there is nothing to hydrate-mismatch.
 */
export function usePersistentState<T>(
  key: string,
  initialValue: T,
  { debounceMs = 400, legacyKeys = [] as readonly string[] } = {},
) {
  const [value, setValue] = useState<T>(initialValue);
  const hydrated = useRef(false);
  const legacyRef = useRef(legacyKeys);

  useEffect(() => {
    const stored = readStore<T | null>(key, null, legacyRef.current);
    if (stored !== null) setValue(stored);
    hydrated.current = true;
  }, [key]);

  useEffect(() => {
    if (!hydrated.current) return;
    const timer = setTimeout(() => writeStore(key, value), debounceMs);
    return () => clearTimeout(timer);
  }, [key, value, debounceMs]);

  return [value, setValue] as const;
}
