import { DownloadManager } from '@/features/downloader/download-manager';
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
    });

    manager.subscribeProgress((progress) => {
      useDownloadStore.getState().applyProgress(progress);
    });

    manager.subscribeJobs((job) => {
      const store = useDownloadStore.getState();
      if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
        store.forget(job.id);
      }
      store.bumpRevision();
    });
  }

  return manager;
}
