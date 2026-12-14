import { DownloadManager } from '@/features/downloader/download-manager';
import { notifyDownloadFinished } from '@/features/downloader/notifications';
import { nativePort } from '@/features/downloader/native';
import * as jobsRepository from '@/lib/database/repositories/download-jobs';
import { useDownloadStore } from '@/stores/download-store';
import { useSettingsStore } from '@/stores/settings-store';

/**
 * The single manager instance for the process.
 *
 * Constructed lazily so importing this module never touches SQLite before
 * `initDatabase()` has run.
 */

let manager: DownloadManager | null = null;

export function getDownloadManager(): DownloadManager {
  if (!manager) {
    manager = new DownloadManager({
      port: nativePort,
      store: jobsRepository,
      maxConcurrent: () => useSettingsStore.getState().maxConcurrentDownloads,
      downloadOptions: () => {
        const state = useSettingsStore.getState();
        return {
          wifiOnly: state.wifiOnly,
          downloadSubtitles: state.downloadSubtitles,
          includeChapters: state.includeChapters,
          embedMetadata: state.embedMetadata,
          embedThumbnail: state.embedThumbnail,
          audioFormat: state.audioFormat,
          downloadLocation: state.downloadLocation,
        };
      },
    });

    manager.subscribeProgress((progress) => {
      useDownloadStore.getState().applyProgress(progress);
    });

    let revisionTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRevision = () => {
      if (revisionTimer) return;
      revisionTimer = setTimeout(() => {
        revisionTimer = null;
        useDownloadStore.getState().bumpRevision();
      }, 200);
    };

    manager.subscribeJobs((job) => {
      const store = useDownloadStore.getState();
      if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
        store.forget(job.id);
      }
      if (job.status === 'completed' || job.status === 'failed') {
        void notifyDownloadFinished(job);
      }
      scheduleRevision();
    });
  }

  return manager;
}





