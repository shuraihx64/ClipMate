import { create } from 'zustand';

import type { DownloadProgress } from '@/types/download';

/**
 * Live progress mirror (docs/ARCHITECTURE.md §5). Never durable truth: the
 * database row is written by the manager at ≤ 1 Hz and wins any disagreement.
 *
 * `revision` is bumped whenever a row changes so list screens re-query instead
 * of polling.
 */

export interface DownloadState {
  progress: Record<string, DownloadProgress>;
  revision: number;
  applyProgress: (progress: DownloadProgress) => void;
  forget: (jobId: string) => void;
  bumpRevision: () => void;
  reset: () => void;
}

export const useDownloadStore = create<DownloadState>((set) => ({
  progress: {},
  revision: 0,

  applyProgress: (progress) =>
    set((state) => {
      const prev = state.progress[progress.jobId];
      const lockedTotal = prev?.totalBytes && prev.totalBytes > 0 ? prev.totalBytes : null;
      const nextTotal = lockedTotal ?? (progress.totalBytes && progress.totalBytes > 0 ? progress.totalBytes : null);
      return {
        progress: {
          ...state.progress,
          [progress.jobId]: {
            ...progress,
            totalBytes: nextTotal,
          },
        },
      };
    }),

  forget: (jobId) =>
    set((state) => {
      if (!(jobId in state.progress)) return state;
      const next = { ...state.progress };
      delete next[jobId];
      return { progress: next };
    }),

  bumpRevision: () => set((state) => ({ revision: state.revision + 1 })),

  reset: () => set({ progress: {}, revision: 0 }),
}));
