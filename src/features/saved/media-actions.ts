import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';

/**
 * Opening and sharing a published video.
 *
 * The file lives in MediaStore behind a `content://` URI, so the app grants the
 * receiving component read access explicitly and passes the real MIME type ?
 * a wrong type breaks the system player and the share sheet.
 */

const FLAG_GRANT_READ_URI_PERMISSION = 1;

export function mimeForExtension(extension: string | null): string {
  return extension?.toLowerCase() === 'mkv' ? 'video/x-matroska' : 'video/mp4';
}

export async function openVideo(fileUri: string, extension: string | null): Promise<void> {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: fileUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    type: mimeForExtension(extension),
  });
}

export async function shareVideo(fileUri: string, extension: string | null): Promise<void> {
  const mimeType = mimeForExtension(extension);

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
    const ext = extension?.toLowerCase() === 'mkv' ? 'mkv' : 'mp4';
    tempUri = `${FileSystemLegacy.cacheDirectory ?? ''}clipmate-share-${Date.now()}.${ext}`;
    await FileSystemLegacy.copyAsync({ from: fileUri, to: tempUri });
    uriToShare = tempUri;
  }

  try {
    await Sharing.shareAsync(uriToShare, { mimeType, dialogTitle: 'Share video' });
  } finally {
    if (tempUri) {
      await FileSystemLegacy.deleteAsync(tempUri, { idempotent: true }).catch(() => undefined);
    }
  }
}
