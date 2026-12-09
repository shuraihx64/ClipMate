import { filterAndSortSaved } from '@/features/saved/filter-saved';
import type { DownloadJob } from '@/types/download';

function makeJob(overrides: Partial<DownloadJob> & { id: string }): DownloadJob {
  return {
    sourceUrl: 'https://www.tiktok.com/@user/video/1',
    canonicalUrl: 'https://www.tiktok.com/@user/video/1',
    platform: 'tiktok',
    videoId: null,
    title: 'Sample video',
    thumbnailUrl: null,
    durationSeconds: 10,
    uploader: null,
    targetQuality: '1080',
    containerFormat: 'mp4',
    actualResolution: '1080p',
    actualCodec: 'h264',
    fileSize: 1000,
    temporaryPath: null,
    fileUri: 'content://media/external/video/media/1',
    displayName: 'sample.mp4',
    fileExtension: 'mp4',
    status: 'completed',
    progress: 100,
    downloadedBytes: 1000,
    errorCode: null,
    errorMessage: null,
    createdAt: 1000,
    updatedAt: 1000,
    completedAt: 1000,
    ...overrides,
  };
}

describe('filterAndSortSaved', () => {
  const jobs: DownloadJob[] = [
    makeJob({
      id: '1',
      platform: 'tiktok',
      title: 'Beta dance',
      uploader: 'alice',
      fileSize: 500,
      completedAt: 2000,
    }),
    makeJob({
      id: '2',
      platform: 'facebook',
      title: 'Alpha cooking',
      uploader: 'bob',
      fileSize: 3000,
      completedAt: 1000,
    }),
    makeJob({
      id: '3',
      platform: 'facebook',
      title: 'Gamma travel',
      uploader: 'carol',
      fileSize: 1500,
      completedAt: 3000,
    }),
  ];

  it('filters by platform', () => {
    const result = filterAndSortSaved(jobs, {
      query: '',
      platform: 'facebook',
      sort: 'newest',
    });
    expect(result.map((j) => j.id)).toEqual(['3', '2']);
  });

  it('filters by search query across title and uploader case-insensitively', () => {
    const byTitle = filterAndSortSaved(jobs, {
      query: 'COOKING',
      platform: 'all',
      sort: 'newest',
    });
    expect(byTitle.map((j) => j.id)).toEqual(['2']);

    const byUploader = filterAndSortSaved(jobs, {
      query: 'carol',
      platform: 'all',
      sort: 'newest',
    });
    expect(byUploader.map((j) => j.id)).toEqual(['3']);
  });

  it('sorts by newest, oldest, largest, and title', () => {
    expect(
      filterAndSortSaved(jobs, { query: '', platform: 'all', sort: 'newest' }).map((j) => j.id),
    ).toEqual(['3', '1', '2']);

    expect(
      filterAndSortSaved(jobs, { query: '', platform: 'all', sort: 'oldest' }).map((j) => j.id),
    ).toEqual(['2', '1', '3']);

    expect(
      filterAndSortSaved(jobs, { query: '', platform: 'all', sort: 'largest' }).map((j) => j.id),
    ).toEqual(['2', '3', '1']);

    expect(
      filterAndSortSaved(jobs, { query: '', platform: 'all', sort: 'title' }).map((j) => j.id),
    ).toEqual(['2', '1', '3']);
  });
});
