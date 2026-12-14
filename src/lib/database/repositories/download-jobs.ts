import { getDatabase } from '@/lib/database';
import { mapJobRow, toDbStatus, type DownloadJobRow } from '@/lib/database/mappers';
import type {
  ContainerFormat,
  DownloadErrorCode,
  DownloadJob,
  JobStatus,
  Platform,
  QualityCeiling,
} from '@/types/download';

/**
 * `download_jobs` repository. The only place these SQL statements exist.
 * Every query is parameterized (RULES.md §7.2).
 */

export interface NewJob {
  id: string;
  sourceUrl: string;
  canonicalUrl: string;
  platform: Platform;
  targetQuality: QualityCeiling;
  containerFormat: ContainerFormat;
  createdAt: number;
}

export interface JobPatch {
  videoId?: string | null;
  title?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  uploader?: string | null;
  actualResolution?: string | null;
  actualCodec?: string | null;
  fileSize?: number | null;
  temporaryPath?: string | null;
  fileUri?: string | null;
  displayName?: string | null;
  fileExtension?: string | null;
  status?: JobStatus;
  progress?: number;
  downloadedBytes?: number;
  errorCode?: DownloadErrorCode | null;
  errorMessage?: string | null;
  completedAt?: number | null;
}

/** Column order used by every SELECT so the row shape stays stable. */
const JOB_COLUMNS = `
  id, source_url, canonical_url, platform, video_id,
  title, thumbnail_url, duration_seconds, uploader,
  target_quality, container_format, actual_resolution, actual_codec,
  file_size, temporary_path, file_uri, display_name, file_extension,
  status, progress, downloaded_bytes, error_code, error_message,
  created_at, updated_at, completed_at
`;

const PATCH_COLUMNS: Record<keyof JobPatch, string> = {
  videoId: 'video_id',
  title: 'title',
  thumbnailUrl: 'thumbnail_url',
  durationSeconds: 'duration_seconds',
  uploader: 'uploader',
  actualResolution: 'actual_resolution',
  actualCodec: 'actual_codec',
  fileSize: 'file_size',
  temporaryPath: 'temporary_path',
  fileUri: 'file_uri',
  displayName: 'display_name',
  fileExtension: 'file_extension',
  status: 'status',
  progress: 'progress',
  downloadedBytes: 'downloaded_bytes',
  errorCode: 'error_code',
  errorMessage: 'error_message',
  completedAt: 'completed_at',
};

export class DuplicateActiveJobError extends Error {
  constructor(readonly existingJobId: string) {
    super('An active job already exists for this video.');
    this.name = 'DuplicateActiveJobError';
  }
}

export async function insertJob(input: NewJob): Promise<DownloadJob> {
  const db = getDatabase();

  const existing = await findActiveByCanonical(input.canonicalUrl);
  if (existing) {
    throw new DuplicateActiveJobError(existing.id);
  }

  await db.runAsync(
    `INSERT INTO download_jobs
       (id, source_url, canonical_url, platform, target_quality, container_format,
        status, progress, downloaded_bytes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'QUEUED', 0, 0, ?, ?)`,
    input.id,
    input.sourceUrl,
    input.canonicalUrl,
    input.platform,
    input.targetQuality,
    input.containerFormat,
    input.createdAt,
    input.createdAt,
  );

  const job = await findById(input.id);
  if (!job) {
    throw new Error('Inserted job could not be read back.');
  }
  return job;
}

export async function findById(id: string): Promise<DownloadJob | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<DownloadJobRow>(
    `SELECT ${JOB_COLUMNS} FROM download_jobs WHERE id = ?`,
    id,
  );
  return row ? mapJobRow(row) : null;
}

export async function findActiveByCanonical(canonicalUrl: string): Promise<DownloadJob | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<DownloadJobRow>(
    `SELECT ${JOB_COLUMNS} FROM download_jobs
      WHERE canonical_url = ?
        AND status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING','FINALIZING','PAUSED')
      LIMIT 1`,
    canonicalUrl,
  );
  return row ? mapJobRow(row) : null;
}

/** Everything Home needs: active work first, then recent failed/cancelled rows. */
export async function listActivity(limit = 20): Promise<DownloadJob[]> {
  const db = getDatabase();
  const rows = await db.getAllAsync<DownloadJobRow>(
    `SELECT ${JOB_COLUMNS} FROM download_jobs
      WHERE status != 'COMPLETED'
      ORDER BY (status IN ('FAILED','CANCELLED')) ASC, created_at DESC
      LIMIT ?`,
    limit,
  );
  return rows.map(mapJobRow);
}

export async function listActive(): Promise<DownloadJob[]> {
  const db = getDatabase();
  const rows = await db.getAllAsync<DownloadJobRow>(
    `SELECT ${JOB_COLUMNS} FROM download_jobs
      WHERE status NOT IN ('COMPLETED','FAILED','CANCELLED')
      ORDER BY created_at ASC`,
  );
  return rows.map(mapJobRow);
}

export async function listSaved(limit = 100, offset = 0): Promise<DownloadJob[]> {
  const db = getDatabase();
  const rows = await db.getAllAsync<DownloadJobRow>(
    `SELECT ${JOB_COLUMNS} FROM download_jobs
      WHERE status = 'COMPLETED'
      ORDER BY completed_at DESC
      LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
  return rows.map(mapJobRow);
}

export async function libraryTotals(): Promise<{ videos: number; bytes: number }> {
  const db = getDatabase();
  const row = await db.getFirstAsync<{ videos: number; bytes: number | null }>(
    `SELECT COUNT(*) AS videos, COALESCE(SUM(file_size), 0) AS bytes
       FROM download_jobs WHERE status = 'COMPLETED'`,
  );
  return { videos: row?.videos ?? 0, bytes: row?.bytes ?? 0 };
}

export async function updateJob(id: string, patch: JobPatch, updatedAt: number): Promise<void> {
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined) as [
    keyof JobPatch,
    JobPatch[keyof JobPatch],
  ][];

  if (entries.length === 0) return;

  const assignments = entries.map(([key]) => `${PATCH_COLUMNS[key]} = ?`);
  const values = entries.map(([key, value]) => {
    if (key === 'status') return toDbStatus(value as JobStatus);
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value as string | number | null;
  });

  const db = getDatabase();
  await db.runAsync(
    `UPDATE download_jobs SET ${assignments.join(', ')}, updated_at = ? WHERE id = ?`,
    ...values,
    updatedAt,
    id,
  );
}

/** Removes the row only. The published file is untouched (RULES.md §7.8). */
export async function deleteJob(id: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM download_jobs WHERE id = ?', id);
}

/** Clear-failed: only rows with no published file, so no media is lost. */
export async function clearUnfinished(): Promise<number> {
  const db = getDatabase();
  const result = await db.runAsync(
    `DELETE FROM download_jobs WHERE status IN ('FAILED','CANCELLED')`,
  );
  return result.changes;
}

/** Clear-history: removes completed rows only; MediaStore files stay on device. */
export async function clearCompletedHistory(): Promise<number> {
  const db = getDatabase();
  const result = await db.runAsync(`DELETE FROM download_jobs WHERE status = 'COMPLETED'`);
  return result.changes;
}
