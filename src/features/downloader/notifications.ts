import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { isEngineAvailable, nativePort } from '@/features/downloader/native';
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
  if (job.status !== 'completed' && job.status !== 'failed') return;
  // Avoid noisy "interrupted" notifications from cold-start reconciliation.
  if (job.errorCode === 'INTERRUPTED') return;
  if (notifiedJobIds.has(job.id)) return;
  notifiedJobIds.add(job.id);

  try {
    const title = job.status === 'completed' ? 'Download complete' : 'Download failed';
    const body =
      job.status === 'completed'
        ? (job.title ?? 'Your media was saved.')
        : (job.errorMessage ?? 'Something went wrong.');

    // Prefer native notification so we can show success/fail icon.
    if (Platform.OS === 'android' && isEngineAvailable()) {
      try {
        if (nativePort?.notifyResult) {
          await nativePort.notifyResult(title, body, job.status === 'completed');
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
        data: { jobId: job.id, status: job.status },
        ...(Platform.OS === 'android' ? { channelId: 'download-results' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Notifications are best-effort; never break downloads.
  }
}
