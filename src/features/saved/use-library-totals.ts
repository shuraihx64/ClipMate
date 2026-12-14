import { useEffect, useState } from 'react';

import { libraryTotals } from '@/lib/database/repositories/download-jobs';
import { useDownloadStore } from '@/stores/download-store';

/** Storage summary for Settings. Re-queries when a row changes. */
export function useLibraryTotals(): { videos: number; bytes: number } {
  const revision = useDownloadStore((state) => state.revision);
  const [totals, setTotals] = useState({ videos: 0, bytes: 0 });

  useEffect(() => {
    let cancelled = false;
    void libraryTotals()
      .then((next) => {
        if (!cancelled) setTotals(next);
      })
      .catch(() => {
        /* Settings still renders; the row shows zero rather than a fake number. */
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  return totals;
}
