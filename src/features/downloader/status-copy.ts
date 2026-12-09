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

export function platformLabel(platform: string): string {
  const map: Record<string, string> = {
    facebook: 'Facebook',
    tiktok: 'TikTok',
    youtube: 'YouTube',
    instagram: 'Instagram',
    x: 'X',
    reddit: 'Reddit',
  };
  const key = (platform || '').toLowerCase();
  if (map[key]) return map[key];
  if (!key || key === 'web') return 'Web';
  return key.charAt(0).toUpperCase() + key.slice(1);
}

