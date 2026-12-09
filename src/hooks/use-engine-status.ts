import { useCallback, useEffect, useState } from 'react';

import { isEngineAvailable, probeEngine, type EngineInfo } from '@/features/downloader/native';

export type EngineStatus = 'checking' | 'ready' | 'unavailable';
export type EngineUnavailableReason = 'not-in-build' | 'start-failed';

export interface EngineStatusResult {
  status: EngineStatus;
  info: EngineInfo | null;
  reason: EngineUnavailableReason | null;
  refresh: () => Promise<void>;
}

/** Probes the native engine. */
export function useEngineStatus(): EngineStatusResult {
  const available = isEngineAvailable();
  const [result, setResult] = useState<EngineStatusResult>(() =>
    available
      ? { status: 'checking', info: null, reason: null, refresh: async () => {} }
      : { status: 'unavailable', info: null, reason: 'not-in-build', refresh: async () => {} },
  );

  const refresh = useCallback(async () => {
    if (!isEngineAvailable()) {
      setResult({ status: 'unavailable', info: null, reason: 'not-in-build', refresh: async () => {} });
      return;
    }
    setResult((prev) => ({ ...prev, status: 'checking' }));
    try {
      const info = await probeEngine();
      setResult(
        info
          ? { status: 'ready', info, reason: null, refresh: async () => {} }
          : { status: 'unavailable', info: null, reason: 'start-failed', refresh: async () => {} },
      );
    } catch (cause: unknown) {
      if (__DEV__) console.warn('[grabber] engine probe failed', cause);
      setResult({ status: 'unavailable', info: null, reason: 'start-failed', refresh: async () => {} });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...result, refresh };
}
