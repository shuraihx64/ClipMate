import { useEffect, useState } from 'react';

import { isEngineAvailable, probeEngine, type EngineInfo } from '@/features/downloader/native';

export type EngineStatus = 'checking' | 'ready' | 'unavailable';

export interface EngineStatusResult {
  status: EngineStatus;
  info: EngineInfo | null;
}

/** Probes the native engine once per mount. No polling. */
export function useEngineStatus(): EngineStatusResult {
  const [result, setResult] = useState<EngineStatusResult>({
    status: isEngineAvailable() ? 'checking' : 'unavailable',
    info: null,
  });

  useEffect(() => {
    if (!isEngineAvailable()) return;

    let cancelled = false;
    probeEngine()
      .then((info) => {
        if (!cancelled) setResult({ status: info ? 'ready' : 'unavailable', info });
      })
      .catch(() => {
        if (!cancelled) setResult({ status: 'unavailable', info: null });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return result;
}
