/**
 * MIME types for a published file.
 *
 * The extension alone is ambiguous (`webm` can be video or audio), but the
 * MediaStore collection is not: the URI the native publisher returns proves
 * whether the row lives in the audio or video collection. That is the primary
 * signal; the extension is only a fallback for legacy rows.
 */

const AUDIO_EXTENSIONS = new Set(['m4a', 'mp3', 'opus', 'ogg', 'oga', 'aac', 'wav', 'flac']);

const AUDIO_MIME: Record<string, string> = {
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  opus: 'audio/ogg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  aac: 'audio/aac',
  wav: 'audio/wav',
  flac: 'audio/flac',
  webm: 'audio/webm',
  mkv: 'audio/x-matroska',
};

const VIDEO_MIME: Record<string, string> = {
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  mov: 'video/quicktime',
};

/** `content://media/external/audio/media/123` vs `.../video/media/...`. */
export function isAudioUri(fileUri: string | null | undefined): boolean {
  if (!fileUri) return false;
  return /^content:\/\/media\/[^/]+\/audio\//.test(fileUri);
}

export function mimeForMedia(extension: string | null, fileUri?: string | null): string {
  const ext = (extension ?? '').toLowerCase();
  const audio = isAudioUri(fileUri) || AUDIO_EXTENSIONS.has(ext);

  if (audio) {
    return AUDIO_MIME[ext] ?? 'audio/mpeg';
  }
  return VIDEO_MIME[ext] ?? 'video/mp4';
}

/** Extension for the cache copy used by the sharing fallback. */
export function shareExtension(extension: string | null): string {
  const ext = (extension ?? '').toLowerCase();
  const known = ext.length >= 2 && ext.length <= 5 && /^[a-z0-9]+$/.test(ext);
  return known ? ext : 'mp4';
}
