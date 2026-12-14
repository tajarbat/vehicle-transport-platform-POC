'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

export interface ApiResource<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  /** Refetch; keeps current data visible while loading. */
  reload: () => Promise<void>;
  setData: (data: T) => void;
}

/** Fetches `path` (null = skip). Re-fetches when the path changes; optional polling. */
export function useApi<T>(path: string | null, options: { refreshMs?: number } = {}): ApiResource<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(path !== null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!path) return;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      if (!silent) setLoading(true);
      try {
        const result = await api<T>(path, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setData(result);
          setError(undefined);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError' && !controller.signal.aborted) setError(err as Error);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [path],
  );

  useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load]);

  useEffect(() => {
    if (!options.refreshMs || !path) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, options.refreshMs);
    return () => window.clearInterval(id);
  }, [load, options.refreshMs, path]);

  return { data, error, loading, reload: () => load(true), setData };
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
