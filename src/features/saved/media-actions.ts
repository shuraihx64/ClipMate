import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';

import { mimeForMedia, shareExtension } from '@/features/saved/media-mime';

export type MissingMediaType = 'Video' | 'Audio';

export function missingMediaMessage(_mediaType: MissingMediaType): string {
  return 'It may have been deleted or moved.';
}

export async function isMediaMissing(fileUri: string): Promise<boolean> {
  try {
    const info = await FileSystemLegacy.getInfoAsync(fileUri);
    return !info.exists;
  } catch {
    // Some content:// URIs cannot be stat()'d; don't block playback on probe failure.
    return false;
  }
}

/**
 * Opening and sharing a published file.
 *
 * The file lives in MediaStore behind a `content://` URI, so opening grants the
 * receiving component read access explicitly and passes the real MIME type.
 * Sharing goes through the system share sheet (not ACTION_VIEW / "Open with").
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

  const available = await Sharing.isAvailableAsync().catch(() => false);
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }

  // expo-sharing shows the Android share sheet, but it needs a file:// URI.
  // MediaStore items are content:// URIs, so copy to cache before sharing.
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
