import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { isEngineAvailable, nativePort } from '@/features/downloader/native';
import { resultKindForStatus } from '@/features/downloader/notification-result';
import type { DownloadJob } from '@/types/download';

let configured = false;
const notifiedJobIds = new Set<string>();

async function ensureConfigured(): Promise<void> {
  if (configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('download-results', {
      name: 'Download results',
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }
}

export async function notifyDownloadFinished(job: DownloadJob): Promise<void> {
  const kind = resultKindForStatus(job.status);
  if (!kind) return;
  // Avoid noisy "interrupted" notifications from cold-start reconciliation.
  if (job.errorCode === 'INTERRUPTED') return;
  if (notifiedJobIds.has(job.id)) return;
  notifiedJobIds.add(job.id);

  try {
    const title =
      kind === 'success'
        ? 'Download complete'
        : kind === 'warning'
          ? 'Download cancelled'
          : 'Download failed';
    const body =
      kind === 'success'
        ? (job.title ?? 'Your media was saved.')
        : kind === 'warning'
          ? (job.title ? `${job.title} — cancelled.` : 'The download was cancelled.')
          : (job.errorMessage ?? 'Something went wrong.');

    // Prefer the native notification: it can carry the per-result icon, which
    // expo-notifications cannot set per notification.
    if (Platform.OS === 'android' && isEngineAvailable()) {
      try {
        if (nativePort?.notifyResult) {
          await nativePort.notifyResult(title, body, kind);
          return;
        }
      } catch {
        // fall through to expo notifications
      }
    }

    await ensureConfigured();
    const permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { jobId: job.id, status: job.status, kind },
        ...(Platform.OS === 'android' ? { channelId: 'download-results' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Notifications are best-effort; never break downloads.
  }
}
