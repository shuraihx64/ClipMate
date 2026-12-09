import type {
  AppSettings,
  DownloadErrorCode,
  DownloadJob,
  JobStatus,
  Platform,
  QualityCeiling,
} from '@/types/download';

/**
 * Row â‡„ domain mapping. `snake_case` never leaves this folder (RULES.md Â§7.7).
 */

export interface DownloadJobRow {
  id: string;
  source_url: string;
  canonical_url: string;
  platform: Platform;
  video_id: string | null;
  title: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  uploader: string | null;
  target_quality: QualityCeiling;
  container_format: 'mp4' | 'mkv' | 'auto';
  actual_resolution: string | null;
  actual_codec: string | null;
  file_size: number | null;
  temporary_path: string | null;
  file_uri: string | null;
  display_name: string | null;
  file_extension: string | null;
  status: string;
  progress: number;
  downloaded_bytes: number;
  error_code: string | null;
  error_message: string | null;
  created_at: number;
  updated_at: number;
  completed_at: number | null;
}

export interface AppSettingsRow {
  id: number;
  theme: AppSettings['theme'];
  video_quality: QualityCeiling;
  audio_quality?: AppSettings['audioQuality'];
  audio_format?: AppSettings['audioFormat'];
  container_format: AppSettings['containerFormat'];
  download_subtitles: number;
  include_chapters?: number;
  embed_metadata: number;
  embed_thumbnail: number;
  wifi_only: number;
  max_concurrent_downloads: number;
  download_location: string;
  created_at: number;
  updated_at: number;
}

const STATUS_TO_DB: Record<JobStatus, string> = {
  queued: 'QUEUED',
  extracting: 'EXTRACTING',
  downloading: 'DOWNLOADING',
  merging: 'MERGING',
  finalizing: 'FINALIZING',
  completed: 'COMPLETED',
  failed: 'FAILED',
  cancelled: 'CANCELLED',
  paused: 'PAUSED',
};

const STATUS_FROM_DB: Record<string, JobStatus> = Object.fromEntries(
  Object.entries(STATUS_TO_DB).map(([status, db]) => [db, status as JobStatus]),
);

export function toDbStatus(status: JobStatus): string {
  return STATUS_TO_DB[status];
}

export function fromDbStatus(value: string): JobStatus {
  const status = STATUS_FROM_DB[value];
  if (!status) {
    throw new Error(`Unknown download_jobs.status: ${value}`);
  }
  return status;
}

export function mapJobRow(row: DownloadJobRow): DownloadJob {
  return {
    id: row.id,
    sourceUrl: row.source_url,
    canonicalUrl: row.canonical_url,
    platform: row.platform,
    videoId: row.video_id,
    title: row.title,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_seconds,
    uploader: row.uploader,
    targetQuality: row.target_quality,
    containerFormat: row.container_format,
    actualResolution: row.actual_resolution,
    actualCodec: row.actual_codec,
    fileSize: row.file_size,
    temporaryPath: row.temporary_path,
    fileUri: row.file_uri,
    displayName: row.display_name,
    fileExtension: row.file_extension,
    status: fromDbStatus(row.status),
    progress: row.progress,
    downloadedBytes: row.downloaded_bytes,
    errorCode: (row.error_code as DownloadErrorCode | null) ?? null,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

export function mapSettingsRow(row: AppSettingsRow): AppSettings {
  return {
    theme: row.theme,
    videoQuality: row.video_quality,
    audioQuality: (row.audio_quality ?? '128') as AppSettings['audioQuality'],
    audioFormat: (row.audio_format ?? 'mp3') as AppSettings['audioFormat'],
    containerFormat: row.container_format,
    downloadSubtitles: row.download_subtitles === 1,
    includeChapters: (row.include_chapters ?? 1) === 1,
    embedMetadata: row.embed_metadata === 1,
    embedThumbnail: row.embed_thumbnail === 1,
    wifiOnly: row.wifi_only === 1,
    maxConcurrentDownloads: (row.max_concurrent_downloads === 2
      ? 2
      : row.max_concurrent_downloads === 3
        ? 3
        : 1) satisfies 1 | 2 | 3,
    downloadLocation: row.download_location,
  };
}




