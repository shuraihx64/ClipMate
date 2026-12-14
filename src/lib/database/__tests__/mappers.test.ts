import {
  fromDbStatus,
  mapJobRow,
  mapSettingsRow,
  toDbStatus,
  type DownloadJobRow,
} from '@/lib/database/mappers';
import type { JobStatus } from '@/types/download';

const row = (overrides: Partial<DownloadJobRow> = {}): DownloadJobRow => ({
  id: 'job-1',
  source_url: 'https://www.facebook.com/watch?v=1',
  canonical_url: 'https://facebook.com/watch?v=1',
  platform: 'facebook',
  video_id: '1',
  title: 'Clip',
  thumbnail_url: null,
  duration_seconds: 12,
  uploader: 'Someone',
  target_quality: '1080',
  container_format: 'mp4',
  actual_resolution: null,
  actual_codec: null,
  file_size: null,
  temporary_path: null,
  file_uri: null,
  display_name: null,
  file_extension: null,
  status: 'DOWNLOADING',
  progress: 42,
  downloaded_bytes: 1024,
  error_code: null,
  error_message: null,
  created_at: 100,
  updated_at: 200,
  completed_at: null,
  ...overrides,
});

const STATUSES: JobStatus[] = [
  'queued',
  'extracting',
  'downloading',
  'merging',
  'finalizing',
  'completed',
  'failed',
  'cancelled',
  'paused',
];

describe('status mapping', () => {
  it.each(STATUSES)('round-trips %s through the database token', (status) => {
    expect(fromDbStatus(toDbStatus(status))).toBe(status);
  });

  it('rejects an unknown token instead of guessing', () => {
    expect(() => fromDbStatus('SOMETHING')).toThrow(/Unknown download_jobs.status/);
  });
});

describe('mapJobRow', () => {
  it('converts snake_case columns into the domain shape', () => {
    const job = mapJobRow(row());

    expect(job).toMatchObject({
      id: 'job-1',
      sourceUrl: 'https://www.facebook.com/watch?v=1',
      canonicalUrl: 'https://facebook.com/watch?v=1',
      platform: 'facebook',
      targetQuality: '1080',
      containerFormat: 'mp4',
      status: 'downloading',
      progress: 42,
      downloadedBytes: 1024,
      createdAt: 100,
      updatedAt: 200,
    });
  });

  it('keeps a completed row with its published file', () => {
    const job = mapJobRow(
      row({
        status: 'COMPLETED',
        file_uri: 'content://media/external/video/media/9',
        file_size: 2048,
        file_extension: 'mp4',
        display_name: 'Clip.mp4',
        completed_at: 300,
      }),
    );

    expect(job.status).toBe('completed');
    expect(job.fileUri).toBe('content://media/external/video/media/9');
    expect(job.fileSize).toBe(2048);
    expect(job.completedAt).toBe(300);
  });

  it('exposes a failure code verbatim', () => {
    const job = mapJobRow(row({ status: 'FAILED', error_code: 'RATE_LIMITED' }));
    expect(job.errorCode).toBe('RATE_LIMITED');
  });
});

describe('mapSettingsRow', () => {
  it('converts integer flags to booleans and clamps concurrency', () => {
    const settings = mapSettingsRow({
      id: 1,
      theme: 'dark',
      video_quality: '720',
      container_format: 'mkv',
      download_subtitles: 1,
      embed_metadata: 0,
      embed_thumbnail: 1,
      wifi_only: 1,
      max_concurrent_downloads: 9,
      download_location: 'Downloads/ClipMate',
      created_at: 1,
      updated_at: 2,
    });

    expect(settings.downloadSubtitles).toBe(true);
    expect(settings.embedMetadata).toBe(false);
    expect(settings.embedThumbnail).toBe(true);
    expect(settings.wifiOnly).toBe(true);
    expect(settings.maxConcurrentDownloads).toBe(1);
  });
});
