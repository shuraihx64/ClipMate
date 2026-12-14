import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteJob, listActivity } from '@/lib/database/repositories/download-jobs';
import { useDownloadStore } from '@/stores/download-store';
import type { DownloadJob } from '@/types/download';

/**
 * Home's list: active work first, then the most recent finished rows.
 *
 * Re-queries when the manager reports a row change (no polling) and after a
 * dismissal. Progress arrives separately through the live store, so a
 * streaming download does not re-run this query per byte.
 */

export interface ActivityResult {
  jobs: DownloadJob[];
  loading: boolean;
  reload: () => Promise<void>;
  /** Removes a finished row from history. Published media is untouched. */
  dismiss: (jobId: string) => Promise<void>;
}

export function useActivity(limit = 20): ActivityResult {
  const revision = useDownloadStore((state) => state.revision);
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async (): Promise<void> => {
    const rows = await listActivity(limit);
    if (!mounted.current) return;
    setJobs(rows);
    setLoading(false);
  }, [limit]);

  useEffect(() => {
    const t = setTimeout(() => { void reload(); }, 120);
    return () => clearTimeout(t);
  }, [reload, revision]);

  const dismiss = useCallback(
    async (jobId: string): Promise<void> => {
      await deleteJob(jobId);
      useDownloadStore.getState().forget(jobId);
      useDownloadStore.getState().bumpRevision();
    },
    [],
  );

  return { jobs, loading, reload, dismiss };
}

