import type { DownloadJob, JobStatus, QualityCeiling } from '@/types/download';

/**
 * Pure job helpers shared by the database layer, the manager and the UI.
 * No I/O, no React.
 */

export const ACTIVE_STATUSES: readonly JobStatus[] = [
  'queued',
  'extracting',
  'downloading',
  'merging',
  'finalizing',
];

export const TERMINAL_STATUSES: readonly JobStatus[] = ['completed', 'failed', 'cancelled'];

export function isActiveStatus(status: JobStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export function isTerminalStatus(status: JobStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function canPause(status: JobStatus): boolean {
  return isActiveStatus(status);
}

export function canResume(status: JobStatus): boolean {
  return status === 'paused' || status === 'failed' || status === 'cancelled';
}

const HEIGHT_TO_CEILING: Record<number, QualityCeiling> = {
  2160: '2160',
  1440: '1440',
  1080: '1080',
  720: '720',
  480: '480',
  360: '360',
};

/** Settings hold pixels; the database stores the token. */
export function qualityFromHeight(height: number): QualityCeiling {
  return HEIGHT_TO_CEILING[height] ?? '1080';
}

/** `null` means "no ceiling" â€” only the `best` token has none. */
export function heightFromQuality(quality: QualityCeiling): number | null {
  if (quality === 'best') return null;
  const value = Number(quality);
  return Number.isFinite(value) ? value : null;
}

/** 0..1 for the progress bar; `null` when the total size is unknown. */
export function progressFraction(job: Pick<DownloadJob, 'progress' | 'status'>): number | null {
  if (job.status === 'merging' || job.status === 'finalizing') return 1;
  if (job.progress <= 0) return null;
  return Math.min(1, job.progress / 100);
}

export function isAudioJob(
  job: Pick<DownloadJob, 'actualCodec' | 'actualResolution' | 'containerFormat' | 'fileExtension'>,
): boolean {
  if (job.actualCodec?.startsWith('audio:')) return true;
  if (job.containerFormat === 'auto' && !job.actualResolution) return true;
  const ext = (job.fileExtension ?? '').toLowerCase();
  return ['m4a', 'mp3', 'opus', 'ogg', 'aac', 'wav', 'flac'].includes(ext) && !job.actualResolution;
}

export function mediaTypeLabel(job: Pick<DownloadJob, 'actualCodec' | 'actualResolution' | 'containerFormat' | 'fileExtension'>): 'Audio' | 'Video' {
  return isAudioJob(job) ? 'Audio' : 'Video';
}


