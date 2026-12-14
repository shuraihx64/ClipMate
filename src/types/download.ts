/**
 * Cross-layer vocabulary for downloads. This is the leaf of the dependency
 * graph: `lib`, `stores`, `features` and `components` may all import it, and it
 * imports nothing from them.
 *
 * Values crossing the native boundary are string literal unions (never enums),
 * so Kotlin and TypeScript agree on the wire format (RULES.md Â§1.6).
 */

export const DOWNLOAD_ERROR_CODES = [
  'UNSUPPORTED_URL',
  'INVALID_URL',
  'DUPLICATE_JOB',
  'EXTRACT_FAILED',
  'VIDEO_UNAVAILABLE',
  'LOGIN_REQUIRED',
  'NO_FORMAT_BELOW_CEILING',
  'NO_AUDIO_STREAM',
  'MERGE_UNAVAILABLE',
  'MERGE_FAILED',
  'NETWORK_UNAVAILABLE',
  'RATE_LIMITED',
  'DISK_FULL',
  'CANCELLED',
  'INTERRUPTED',
  'PERMISSION_DENIED',
  'PUBLISH_FAILED',
  'ENGINE_UNAVAILABLE',
  'UNKNOWN',
] as const;

export type DownloadErrorCode = (typeof DOWNLOAD_ERROR_CODES)[number];

export interface DownloadError {
  code: DownloadErrorCode;
  /** Developer-facing detail. Never rendered to the user. */
  message: string;
  retryable: boolean;
}

export const JOB_STATUSES = [
  'queued',
  'extracting',
  'downloading',
  'merging',
  'finalizing',
  'completed',
  'failed',
  'cancelled',
  'paused',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export type Platform = string;

export type QualityCeiling = 'best' | '2160' | '1440' | '1080' | '720' | '480' | '360';

export type ContainerFormat = 'mp4' | 'mkv' | 'auto';
export type MediaType = 'video' | 'audio';

export interface Chapter {
  startTime: number;
  endTime: number;
  title: string;
}

export interface VideoMetadata {
  /** Extractor id when known; informational only. */
  id: string | null;
  title: string;
  uploader: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  webpageUrl: string;
  platform: Platform;
  chapters: Chapter[];
}

export interface FormatSummary {
  /** Extraction-scoped token. Never persisted. */
  formatId: string;
  ext: string;
  height: number | null;
  width: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  /** Total bitrate in kbit/s. */
  bitrate: number | null;
  filesizeBytes: number | null;
  language: string | null;
}

export interface ExtractedVideo {
  metadata: VideoMetadata;
  formats: FormatSummary[];
}

/** Progress payload from the native engine. Nulls mean "not reported". */
export interface DownloadProgress {
  jobId: string;
  status: JobStatus;
  downloadedBytes: number;
  totalBytes: number | null;
  speedBytesPerSecond: number | null;
  etaSeconds: number | null;
}

/** What the native module produced after a successful publish. */
export interface PublishedFile {
  jobId: string;
  fileUri: string;
  displayName: string;
  fileSize: number;
  fileExtension: string;
  resolution: string | null;
  codec: string | null;
}

export type FinishedOutcome = 'completed' | 'failed' | 'cancelled';

export interface DownloadFinished {
  jobId: string;
  outcome: FinishedOutcome;
  file: PublishedFile | null;
  error: DownloadError | null;
}

/** Durable row shape. Produced by `src/lib/database` only (RULES.md Â§7.7). */
export interface DownloadJob {
  id: string;
  sourceUrl: string;
  canonicalUrl: string;
  platform: Platform;
  videoId: string | null;

  title: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  uploader: string | null;

  targetQuality: QualityCeiling;
  containerFormat: ContainerFormat;
  actualResolution: string | null;
  actualCodec: string | null;

  fileSize: number | null;
  temporaryPath: string | null;
  fileUri: string | null;
  displayName: string | null;
  fileExtension: string | null;

  status: JobStatus;
  /** 0..100, persisted at most once per second. */
  progress: number;
  downloadedBytes: number;

  errorCode: DownloadErrorCode | null;
  /** Already-mapped user copy. Never raw upstream text. */
  errorMessage: string | null;

  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

/** Settings mirror of the single `app_settings` row. */
export type AudioQuality = 'best' | '320' | '192' | '128' | '64';
export type AudioFormat = 'm4a' | 'mp3' | 'opus';

export interface AppSettings {
  theme: 'light' | 'dark' | 'amoled' | 'system';
  videoQuality: QualityCeiling;
  audioQuality: AudioQuality;
  audioFormat: AudioFormat;
  containerFormat: ContainerFormat;
  downloadSubtitles: boolean;
  includeChapters: boolean;
  embedMetadata: boolean;
  embedThumbnail: boolean;
  wifiOnly: boolean;
  maxConcurrentDownloads: 1 | 2 | 3;
  downloadLocation: string;
}






