import { useMemo } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Container, MediaType } from '@/features/downloader/format-selector';
import { getDownloadManager } from '@/features/downloader/manager-instance';
import type { StartOutcome } from '@/features/downloader/download-manager';
import { extractMedia } from '@/features/downloader/native';
import type { ExtractedVideo } from '@/types/download';

/**
 * Screen-facing download actions. Screens never touch the manager instance or
 * the native port directly; this hook is the seam.
 */

export interface DownloadActions {
  inspect: (url: string) => Promise<ExtractedVideo>;
  start: (
    url: string,
    ceiling: number,
    container: Container,
    mediaType?: MediaType,
    options?: { formatId?: string },
  ) => Promise<StartOutcome>;
  cancel: (jobId: string) => Promise<void>;
  retry: (jobId: string) => Promise<StartOutcome>;
}

let notificationPermissionAsked = false;

/**
 * Requests `POST_NOTIFICATIONS` once on the first download intent (Android 13+).
 * Denial never blocks downloading â€” the in-app Activity list still shows progress.
 */
async function requestNotificationPermissionOnce(): Promise<void> {
  if (notificationPermissionAsked) return;
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  notificationPermissionAsked = true;

  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (!permission) return;

  try {
    const alreadyGranted = await PermissionsAndroid.check(permission);
    if (!alreadyGranted) {
      await PermissionsAndroid.request(permission);
    }
  } catch {
    // Non-fatal: downloads continue without system notifications (and without completion alerts).
  }
}

export function useDownloadAction(): DownloadActions {
  return useMemo(() => {
    const manager = getDownloadManager();
    return {
      inspect: (url: string) => extractMedia(url),
      start: async (
        url: string,
        ceiling: number,
        container: Container,
        mediaType: MediaType = 'video',
        options?: { formatId?: string },
      ) => {
        await requestNotificationPermissionOnce();
        return manager.start({ url, ceiling, container, mediaType, formatId: options?.formatId });
      },
      cancel: (jobId: string) => manager.cancel(jobId),
      retry: async (jobId: string) => {
        await requestNotificationPermissionOnce();
        return manager.retry(jobId);
      },
    };
  }, []);
}



