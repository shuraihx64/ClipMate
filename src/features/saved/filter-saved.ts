import type { DownloadJob, Platform } from '@/types/download';

export type SavedPlatformFilter = 'all' | Platform;
export type SavedSort = 'newest' | 'oldest' | 'largest' | 'title';

export interface SavedFilterOptions {
  query: string;
  platform: SavedPlatformFilter;
  sort: SavedSort;
}

/**
 * Pure filter + sort for the Saved library. Keeps `saved.tsx` free of business
 * logic and lets us test every combination deterministically.
 */
export function filterAndSortSaved(
  videos: readonly DownloadJob[],
  options: SavedFilterOptions,
): DownloadJob[] {
  const trimmed = options.query.trim().toLowerCase();

  const filtered = videos.filter((job) => {
    if (options.platform !== 'all' && job.platform !== options.platform) {
      return false;
    }
    if (!trimmed) return true;
    const haystack = [job.title, job.displayName, job.uploader]
      .filter((part): part is string => Boolean(part))
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });

  return [...filtered].sort((a, b) => {
    switch (options.sort) {
      case 'oldest':
        return (a.completedAt ?? a.createdAt) - (b.completedAt ?? b.createdAt);
      case 'largest':
        return (b.fileSize ?? 0) - (a.fileSize ?? 0);
      case 'title': {
        const titleA = (a.title ?? a.displayName ?? '').toLowerCase();
        const titleB = (b.title ?? b.displayName ?? '').toLowerCase();
        return titleA.localeCompare(titleB);
      }
      case 'newest':
      default:
        return (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt);
    }
  });
}
