import type { DownloadError, DownloadErrorCode } from '@/features/downloader/types';

/**
 * User-facing copy for every error code. Nothing here interpolates upstream
 * text, URLs, cookies or stack traces.
 */
const COPY: Record<DownloadErrorCode, { title: string; retryable: boolean }> = {
  INVALID_URL: { title: 'That does not look like a valid link.', retryable: false },
  UNSUPPORTED_URL: { title: 'That link is not supported or is not a public media URL.', retryable: false },
  DUPLICATE_JOB: { title: 'That video is already in your downloads.', retryable: false },
  EXTRACT_FAILED: { title: 'Could not read this video. Try again in a moment.', retryable: true },
  VIDEO_UNAVAILABLE: { title: 'This video is no longer available.', retryable: false },
  LOGIN_REQUIRED: { title: 'This video needs an account, so it cannot be downloaded.', retryable: false },
  NO_FORMAT_BELOW_CEILING: { title: 'No version of this video fits your quality ceiling.', retryable: false },
  NO_AUDIO_STREAM: { title: 'The video has no audio track available.', retryable: false },
  MERGE_UNAVAILABLE: { title: 'This video needs merging, and the media engine is unavailable.', retryable: false },
  MERGE_FAILED: { title: 'The audio and video could not be combined.', retryable: true },
  NETWORK_UNAVAILABLE: { title: 'No connection. Check your network and retry.', retryable: true },
  RATE_LIMITED: { title: 'The site is limiting requests. Wait a few minutes.', retryable: true },
  DISK_FULL: { title: 'There is not enough free space to save this video.', retryable: false },
  CANCELLED: { title: 'Download cancelled.', retryable: false },
  INTERRUPTED: { title: 'The download was interrupted before it finished.', retryable: true },
  PERMISSION_DENIED: { title: 'Storage permission is required to save videos.', retryable: false },
  PUBLISH_FAILED: { title: 'The video downloaded but could not be added to your gallery.', retryable: true },
  ENGINE_UNAVAILABLE: { title: 'The download engine is not installed in this build.', retryable: false },
  UNKNOWN: { title: 'Something went wrong. Try again.', retryable: true },
};

export function makeError(code: DownloadErrorCode, message: string): DownloadError {
  return { code, message, retryable: COPY[code].retryable };
}

export function errorTitle(code: DownloadErrorCode): string {
  return COPY[code].title;
}

