import { useCallback, useEffect, useRef, useState } from 'react';

import {
  deleteJob,
  libraryTotals,
  listSaved,
} from '@/lib/database/repositories/download-jobs';
import { getDownloadManager } from '@/features/downloader/manager-instance';
import { useDownloadStore } from '@/stores/download-store';
import type { DownloadJob } from '@/types/download';

/**
 * Saved library: completed rows, newest first, plus storage totals.
 * Deleting the video (file + row) goes through the engine; deleting the row
 * alone is a separate action (docs/DATABASE_SCHEMA.md Â§6).
 */

export interface SavedVideosResult {
  videos: DownloadJob[];
  totals: { videos: number; bytes: number };
  loading: boolean;
  reload: () => Promise<void>;
  /** Removes the row only â€” the file stays in the gallery. */
  removeFromHistory: (id: string) => Promise<void>;
  /** Deletes through MediaStore, then the row. Throws on engine failure. */
  deleteVideo: (job: DownloadJob) => Promise<void>;
}

const EMPTY_TOTALS = { videos: 0, bytes: 0 };

export function useSavedVideos(): SavedVideosResult {
  const revision = useDownloadStore((state) => state.revision);
  const [videos, setVideos] = useState<DownloadJob[]>([]);
  const [totals, setTotals] = useState<{ videos: number; bytes: number }>(EMPTY_TOTALS);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async (): Promise<void> => {
    const [rows, nextTotals] = await Promise.all([listSaved(), libraryTotals()]);
    if (!mounted.current) return;
    setVideos(rows);
    setTotals(nextTotals);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void reload(); }, 120);
    return () => clearTimeout(t);
  }, [reload, revision]);

  const removeFromHistory = useCallback(
    async (id: string): Promise<void> => {
      await deleteJob(id);
      useDownloadStore.getState().bumpRevision();
    },
    [],
  );

  const deleteVideo = useCallback(async (job: DownloadJob): Promise<void> => {
    if (!job.fileUri) {
      throw new Error('This video has no published file to delete.');
    }
    const manager = getDownloadManager();
    // Deletion is a native MediaStore operation; the port is not exposed here,
    // so the manager owns the call and the row cleanup.
    await manager.deleteVideo(job);
    useDownloadStore.getState().bumpRevision();
  }, []);

  return { videos, totals, loading, reload, removeFromHistory, deleteVideo };
}

