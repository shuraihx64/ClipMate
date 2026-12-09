import { useMemo } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Container, MediaType } from '@/features/downloader/format-selector';
import { getDownloadManager } from '@/features/downloader/manager-instance';
import type { StartOutcome } from '@/features/downloader/download-manager';
import { extractMedia } from '@/features/downloader/native';
import type { ExtractedVideo } from '@/types/download';

export interface DownloadActions {
  inspect: (url: string) => Promise<ExtractedVideo>;
  start: (
    url: string,
    ceiling: number,
    container: Container,
    mediaType?: MediaType,
    options?: { formatId?: string },
  ) => Promise<StartOutcome>;
  pause: (jobId: string) => Promise<void>;
  resume: (jobId: string) => Promise<StartOutcome>;
  cancel: (jobId: string) => Promise<void>;
  retry: (jobId: string) => Promise<StartOutcome>;
}

let notificationPermissionAsked = false;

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
    // Non-fatal.
  }
}

export function useDownloadAction(): DownloadActions {
  return useMemo(() => {
    const manager = getDownloadManager();
    return {
      inspect: (url: string) => extractMedia(url),
      start: async (url: string, ceiling: number, container: Container, mediaType: MediaType = 'video', options?: { formatId?: string }) => {
        await requestNotificationPermissionOnce();
        return manager.start({ url, ceiling, container, mediaType, formatId: options?.formatId });
      },
      pause: (jobId: string) => manager.pause(jobId),
      resume: async (jobId: string) => {
        await requestNotificationPermissionOnce();
        return manager.resume(jobId);
      },
      cancel: (jobId: string) => manager.cancel(jobId),
      retry: async (jobId: string) => {
        await requestNotificationPermissionOnce();
        return manager.retry(jobId);
      },
    };
  }, []);
}
