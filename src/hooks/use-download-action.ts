import { useMemo } from 'react';

import type { Container } from '@/features/downloader/format-selector';
import { getDownloadManager } from '@/features/downloader/manager-instance';
import type { StartOutcome } from '@/features/downloader/download-manager';

/**
 * Screen-facing download actions. Screens never touch the manager instance or
 * the native port directly; this hook is the seam.
 */

export interface DownloadActions {
  start: (url: string, ceiling: number, container: Container) => Promise<StartOutcome>;
  cancel: (jobId: string) => Promise<void>;
  retry: (jobId: string) => Promise<StartOutcome>;
}

export function useDownloadAction(): DownloadActions {
  return useMemo(() => {
    const manager = getDownloadManager();
    return {
      start: (url: string, ceiling: number, container: Container) =>
        manager.start({ url, ceiling, container }),
      cancel: (jobId: string) => manager.cancel(jobId),
      retry: (jobId: string) => manager.retry(jobId),
    };
  }, []);
}
