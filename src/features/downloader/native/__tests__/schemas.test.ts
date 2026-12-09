import {
  downloadFinishedSchema,
  downloadProgressSchema,
  extractedVideoSchema,
  parseFinished,
  parseProgress,
  publishedFileSchema,
} from '@/features/downloader/native/schemas';

const progress = {
  jobId: 'job-1',
  status: 'downloading',
  downloadedBytes: 10,
  totalBytes: 100,
  speedBytesPerSecond: 5,
  etaSeconds: 18,
};

const file = {
  jobId: 'job-1',
  fileUri: 'content://media/external/video/media/1',
  displayName: 'Clip.mp4',
  fileSize: 2048,
  fileExtension: 'mp4',
  resolution: '1280x720',
  codec: 'h264',
};

describe('downloadProgressSchema', () => {
  it('accepts the exact native payload', () => {
    expect(parseProgress(progress)).toMatchObject(progress);
  });

  it('accepts unknown totals as null', () => {
    expect(
      parseProgress({ ...progress, totalBytes: null, speedBytesPerSecond: null, etaSeconds: null }),
    ).toMatchObject({ totalBytes: null });
  });

  it('rejects a missing field rather than defaulting it', () => {
    const partial: Record<string, unknown> = { ...progress };
    delete partial.totalBytes;
    expect(() => parseProgress(partial)).toThrow();
  });

  it('rejects an unexpected field', () => {
    expect(() => parseProgress({ ...progress, extra: 1 })).toThrow();
  });

  it('rejects an unknown status', () => {
    expect(() => parseProgress({ ...progress, status: 'exploding' })).toThrow();
  });
});

describe('downloadFinishedSchema', () => {
  it('accepts a completed job with a published file', () => {
    const payload = { jobId: 'job-1', outcome: 'completed', file, error: null };
    expect(parseFinished(payload)).toMatchObject({ outcome: 'completed', file });
  });

  it('accepts a failure with a code from the shared vocabulary', () => {
    const payload = {
      jobId: 'job-1',
      outcome: 'failed',
      file: null,
      error: { code: 'RATE_LIMITED', message: '429', retryable: true },
    };
    expect(parseFinished(payload)).toMatchObject({ outcome: 'failed' });
  });

  it('rejects an unknown error code', () => {
    const payload = {
      jobId: 'job-1',
      outcome: 'failed',
      file: null,
      error: { code: 'MADE_UP', message: '', retryable: false },
    };
    expect(() => parseFinished(payload)).toThrow();
  });
});

describe('publishedFileSchema', () => {
  it('requires a positive size', () => {
    expect(() => publishedFileSchema.parse({ ...file, fileSize: 0 })).toThrow();
  });

  it('requires a non-empty uri', () => {
    expect(() => publishedFileSchema.parse({ ...file, fileUri: '' })).toThrow();
  });
});

describe('extractedVideoSchema', () => {
  it('accepts the extraction payload and its nullable fields', () => {
    const payload = {
      metadata: {
        id: null,
        title: 'Clip',
        uploader: null,
        durationSeconds: null,
        thumbnailUrl: null,
        webpageUrl: 'https://www.tiktok.com/@a/video/1',
        platform: 'tiktok',
      },
      formats: [
        {
          formatId: 'h264-720',
          ext: 'mp4',
          height: 720,
          width: 1280,
          fps: 30,
          videoCodec: 'avc1',
          audioCodec: null,
          bitrate: 1200,
          filesizeBytes: null,
        },
      ],
    };

    expect(extractedVideoSchema.parse(payload).metadata.platform).toBe('tiktok');
  });

  it('rejects a non-URL thumbnail instead of rendering a broken image', () => {
    const payload = {
      metadata: {
        id: '1',
        title: 'Clip',
        uploader: null,
        durationSeconds: null,
        thumbnailUrl: 'not a url',
        webpageUrl: 'https://facebook.com/watch?v=1',
        platform: 'facebook',
      },
      formats: [],
    };

    expect(() => extractedVideoSchema.parse(payload)).toThrow();
  });
});

describe('downloadFinishedSchema', () => {
  it('is the shape the port sends, not a superset', () => {
    const parsed = downloadFinishedSchema.parse({
      jobId: 'job-1',
      outcome: 'cancelled',
      file: null,
      error: { code: 'CANCELLED', message: 'Cancelled by the user.', retryable: false },
    });
    expect(parsed.outcome).toBe('cancelled');
  });

  it('matches the progress schema for a mid-download tick', () => {
    expect(downloadProgressSchema.shape.status.safeParse('merging').success).toBe(true);
  });
});
