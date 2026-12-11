import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';

import { mimeForMedia, shareExtension } from '@/features/saved/media-mime';

/**
 * Opening and sharing a published file.
 *
 * The file lives in MediaStore behind a `content://` URI, so the app grants the
 * receiving component read access explicitly and passes the real MIME type ?
 * a wrong type breaks the system player and the share sheet. Audio rows must be
 * opened as audio, or a music player will not resolve the VIEW intent.
 */

const FLAG_GRANT_READ_URI_PERMISSION = 1;

export async function openVideo(fileUri: string, extension: string | null): Promise<void> {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: fileUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    type: mimeForMedia(extension, fileUri),
  });
}

export async function shareVideo(fileUri: string, extension: string | null): Promise<void> {
  const mimeType = mimeForMedia(extension, fileUri);

  // Fast path: share the content:// URI directly via system SEND intent.
  try {
    const result = await IntentLauncher.startActivityAsync('android.intent.action.SEND', {
      type: mimeType,
      flags: FLAG_GRANT_READ_URI_PERMISSION,
      extra: {
        'android.intent.extra.STREAM': fileUri,
      },
    });
    // Some launchers resolve with a result even when cancelled; treat as success.
    if (result) return;
  } catch {
    // fall through to copy+share
  }

  // Fallback: expo-sharing needs a file:// URI, so copy content:// to cache.
  const available = await Sharing.isAvailableAsync().catch(() => false);
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }

  let uriToShare = fileUri;
  let tempUri: string | null = null;
  if (fileUri.startsWith('content://')) {
    const ext = shareExtension(extension);
    tempUri = `${FileSystemLegacy.cacheDirectory ?? ''}clipmate-share-${Date.now()}.${ext}`;
    await FileSystemLegacy.copyAsync({ from: fileUri, to: tempUri });
    uriToShare = tempUri;
  }

  try {
    await Sharing.shareAsync(uriToShare, { mimeType, dialogTitle: 'Share' });
  } finally {
    if (tempUri) {
      await FileSystemLegacy.deleteAsync(tempUri, { idempotent: true }).catch(() => undefined);
    }
  }
}
