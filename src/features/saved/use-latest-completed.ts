import { useCallback, useEffect, useRef, useState } from 'react';

import { listSaved } from '@/lib/database/repositories/download-jobs';
import { useDownloadStore } from '@/stores/download-store';
import type { DownloadJob } from '@/types/download';

/** Most recently completed download, for the Home screen success card. */
export function useLatestCompleted(): DownloadJob | null {
  const revision = useDownloadStore((state) => state.revision);
  const [job, setJob] = useState<DownloadJob | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (): Promise<void> => {
    const [latest] = await listSaved(1, 0);
    if (!mounted.current) return;
    setJob(latest ?? null);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 120);
    return () => clearTimeout(t);
  }, [load, revision]);

  return job;
}
