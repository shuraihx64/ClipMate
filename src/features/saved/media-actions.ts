import * as IntentLauncher from 'expo-intent-launcher';

/**
 * Opening and sharing a published video.
 *
 * The file lives in MediaStore behind a `content://` URI, so the app grants the
 * receiving component read access explicitly and passes the real MIME type —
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
  await IntentLauncher.startActivityAsync('android.intent.action.SEND', {
    type: mimeForExtension(extension),
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    extra: {
      'android.intent.extra.STREAM': fileUri,
    },
  });
}
