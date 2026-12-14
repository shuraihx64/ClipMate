import type { NotificationKind } from '@/features/downloader/native/port';
import type { JobStatus } from '@/types/download';

/**
 * Result icon chosen for a terminal job status. `success` is a tick, `error` a cross,
 * and `warning` an exclamation: a cancelled download did not fail, it just did not finish.
 * Non-terminal statuses return `null` and never post a result notification.
 */
export function resultKindForStatus(status: JobStatus): NotificationKind | null {
  switch (status) {
    case 'completed':
      return 'success';
    case 'failed':
      return 'error';
    case 'cancelled':
      return 'warning';
    default:
      return null;
  }
}
