"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface AsyncState<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
  reload: () => void;
}

interface Settled<T> {
  request: object; // identifies which request this result belongs to
  data: T | null;
  error: Error | null;
}

/**
 * Loads data when mounted, when `load` changes, or on reload().
 * `loading` is derived: it is true until a result for the *current* request has arrived,
 * so stale responses from an earlier request can never be shown.
 */
export function useAsync<T>(load: () => Promise<T>): AsyncState<T> {
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tick intentionally forces a new request
  const request = useMemo(() => ({}), [load, tick]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => !cancelled && setSettled({ request, data, error: null }))
      .catch((err: unknown) => {
        if (cancelled) return;
        setSettled({ request, data: null, error: err instanceof Error ? err : new Error("Unknown error") });
      });
    return () => {
      cancelled = true;
    };
  }, [load, request]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = settled && settled.request === request ? settled : null;
  // While a reload is in flight keep showing the previous data instead of flashing blank.
  const shown = current ?? settled;
  return {
    data: shown?.data ?? null,
    error: current?.error ?? null,
    loading: current === null,
    reload,
  };
}
