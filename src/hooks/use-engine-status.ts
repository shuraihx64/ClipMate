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
  const [status, setStatus] = useState<EngineStatus>(isEngineAvailable() ? 'checking' : 'unavailable');
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const [reason, setReason] = useState<EngineUnavailableReason | null>(isEngineAvailable() ? null : 'not-in-build');

  const refresh = useCallback(async () => {
    if (!isEngineAvailable()) {
      setStatus('unavailable');
      setInfo(null);
      setReason('not-in-build');
      return;
    }
    setStatus('checking');
    try {
      const next = await probeEngine();
      if (next) {
        setStatus('ready');
        setInfo(next);
        setReason(null);
      } else {
        setStatus('unavailable');
        setInfo(null);
        setReason('start-failed');
      }
    } catch (cause: unknown) {
      if (__DEV__) console.warn('[clipmate] engine probe failed', cause);
      setStatus('unavailable');
      setInfo(null);
      setReason('start-failed');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { status, info, reason, refresh };
}
