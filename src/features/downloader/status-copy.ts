import type { JobStatus } from '@/types/download';

/** One place for the status vocabulary the cards render. */
export function jobStatusLabel(status: JobStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'extracting':
      return 'Reading video';
    case 'downloading':
      return 'Downloading';
    case 'merging':
      return 'Combining audio';
    case 'finalizing':
      return 'Saving to your gallery';
    case 'paused':
      return 'Paused';
    case 'completed':
      return 'Saved';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Working';
  }
}

export function platformLabel(platform: 'facebook' | 'tiktok'): string {
  return platform === 'facebook' ? 'Facebook' : 'TikTok';
}
