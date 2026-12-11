import {
  DownloadManager,
  type DownloadManagerDeps,
  type JobStore,
} from '@/features/downloader/download-manager';
import type {
  DownloaderPort,
  EngineInfo,
  NativeJobSnapshot,
  PortEvent,
  StartRequest,
} from '@/features/downloader/native/port';
import type { JobPatch, NewJob } from '@/lib/database/repositories/download-jobs';
import type {
  DownloadFinished,
  DownloadJob,
  DownloadProgress,
  ExtractedVideo,
  JobStatus,
} from '@/types/download';

const FACEBOOK_URL = 'https://www.facebook.com/watch?v=1';

const CHAPTERS = [
  { startTime: 0, endTime: 5, title: 'Intro' },
  { startTime: 5, endTime: 12, title: 'Main' },
];

const extraction = (
  formats: ExtractedVideo['formats'],
  chapters: ExtractedVideo['metadata']['chapters'] = [],
): ExtractedVideo => ({
  metadata: {
    id: 'v1',
    title: 'Sunset clip',
    uploader: 'Someone',
    durationSeconds: 12,
    thumbnailUrl: 'https://example.com/thumb.jpg',
    webpageUrl: FACEBOOK_URL,
    platform: 'facebook',
    chapters,
  },
  formats,
});

const combined720: ExtractedVideo['formats'][number] = {
  formatId: 'fmt-720',
  ext: 'mp4',
  height: 720,
  width: 1280,
  fps: 30,
  videoCodec: 'avc1',
  audioCodec: 'mp4a',
  bitrate: 1000,
  filesizeBytes: 4_000_000,
  language: null,
};

const videoOnly720: ExtractedVideo['formats'][number] = {
  ...combined720,
  formatId: 'video-720',
  audioCodec: null,
};

const audioOnly: ExtractedVideo['formats'][number] = {
  ...combined720,
  formatId: 'audio-1',
  ext: 'm4a',
  height: null,
  width: null,
  videoCodec: null,
  bitrate: 128,
};

class FakeStore implements JobStore {
  readonly jobs = new Map<string, DownloadJob>();

  async insertJob(input: NewJob): Promise<DownloadJob> {
    const existing = await this.findActiveByCanonical(input.canonicalUrl);
    if (existing) throw new Error('duplicate');

    const job: DownloadJob = {
      id: input.id,
      sourceUrl: input.sourceUrl,
      canonicalUrl: input.canonicalUrl,
      platform: input.platform,
      videoId: null,
      title: null,
      thumbnailUrl: null,
      durationSeconds: null,
      uploader: null,
      targetQuality: input.targetQuality,
      containerFormat: input.containerFormat,
      actualResolution: null,
      actualCodec: null,
      fileSize: null,
      temporaryPath: null,
      fileUri: null,
      displayName: null,
      fileExtension: null,
      status: 'queued',
      progress: 0,
      downloadedBytes: 0,
      errorCode: null,
      errorMessage: null,
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
      completedAt: null,
    };

    this.jobs.set(job.id, job);
    return job;
  }

  async findActiveByCanonical(canonicalUrl: string): Promise<DownloadJob | null> {
    for (const job of this.jobs.values()) {
      if (job.canonicalUrl === canonicalUrl && isActive(job.status)) return job;
    }
    return null;
  }

  async findById(id: string): Promise<DownloadJob | null> {
    return this.jobs.get(id) ?? null;
  }

  async updateJob(id: string, patch: JobPatch, updatedAt: number): Promise<void> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`missing job ${id}`);
    this.jobs.set(id, { ...job, ...patch, updatedAt });
  }

  async listActive(): Promise<DownloadJob[]> {
    return [...this.jobs.values()].filter((job) => isActive(job.status));
  }

  async deleteJob(id: string): Promise<void> {
    this.jobs.delete(id);
  }
}

class FakePort implements DownloaderPort {
  readonly requests: StartRequest[] = [];
  readonly cancelled: string[] = [];
  readonly deleted: string[] = [];
  engineInfo: EngineInfo = {
    pythonVersion: '3.14.6',
    ytdlpVersion: '2026.12.6',
    ffmpegVersion: '6.0',
  };
  extractResult: ExtractedVideo | Error = extraction([combined720]);
  extractGate: Promise<void> | null = null;
  snapshot: NativeJobSnapshot | null = null;
  deleteResult = true;

  private readonly listeners = new Set<(event: PortEvent) => void>();

  async probe(): Promise<EngineInfo> {
    return this.engineInfo;
  }

  async extract(): Promise<ExtractedVideo> {
    if (this.extractGate) await this.extractGate;
    if (this.extractResult instanceof Error) throw this.extractResult;
    return this.extractResult;
  }

  async start(request: StartRequest): Promise<{ jobId: string }> {
    this.requests.push(request);
    return { jobId: request.jobId };
  }

  async cancel(jobId: string): Promise<void> {
    this.cancelled.push(jobId);
  }

  async getJob(): Promise<NativeJobSnapshot | null> {
    return this.snapshot;
  }

  async deleteVideo(fileUri: string): Promise<boolean> {
    this.deleted.push(fileUri);
    return this.deleteResult;
  }

  subscribe(listener: (event: PortEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emitProgress(progress: DownloadProgress): void {
    for (const listener of this.listeners) listener({ type: 'progress', progress });
  }

  emitFinished(finished: DownloadFinished): void {
    for (const listener of this.listeners) listener({ type: 'finished', finished });
  }
}

function isActive(status: JobStatus): boolean {
  return ['queued', 'extracting', 'downloading', 'merging', 'finalizing', 'paused'].includes(
    status,
  );
}

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function setup(
  overrides: {
    port?: DownloaderPort | null;
    downloadOptions?: DownloadManagerDeps['downloadOptions'];
  } = {},
) {
  const store = new FakeStore();
  const port = overrides.port === undefined ? new FakePort() : overrides.port;
  let clock = 1_000;
  let counter = 0;

  const manager = new DownloadManager({
    port,
    store,
    now: () => (clock += 1),
    createId: () => `job-${++counter}`,
    persistIntervalMs: 0,
    emitIntervalMs: 0,
    maxConcurrent: () => 2,
    downloadOptions: overrides.downloadOptions,
  });

  manager.attach();

  return { manager, store, port: port instanceof FakePort ? port : null };
}

describe('DownloadManager.start', () => {
  it('persists the job, extracts, selects and starts the engine', async () => {
    const { manager, store, port } = setup();

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome).toEqual({ ok: true, jobId: 'job-1' });

    const job = store.jobs.get('job-1');
    expect(job).toMatchObject({
      status: 'downloading',
      title: 'Sunset clip',
      uploader: 'Someone',
      targetQuality: '1080',
      containerFormat: 'mp4',
      progress: 0,
    });

    expect(port?.requests).toHaveLength(1);
    expect(port?.requests[0]).toMatchObject({
      jobId: 'job-1',
      videoFormatId: 'fmt-720',
      audioFormatId: null,
      container: 'mp4',
      title: 'Sunset clip',
      maxConcurrent: 2,
    });
  });

  it('forwards extracted chapters to the engine when the setting is enabled', async () => {
    const { manager, port } = setup();
    if (!port) throw new Error('expected fake port');
    port.extractResult = extraction([combined720], CHAPTERS);

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    expect(outcome).toEqual({ ok: true, jobId: 'job-1' });
    expect(port.requests[0]).toMatchObject({
      includeChapters: true,
      chapters: CHAPTERS,
    });
  });

  it('sends no chapters when the Include chapters setting is off', async () => {
    const { manager, port } = setup({
      downloadOptions: () => ({
        wifiOnly: false,
        downloadSubtitles: true,
        includeChapters: false,
        embedMetadata: true,
        embedThumbnail: true,
        audioFormat: 'mp3',
        downloadLocation: 'Downloads/ClipMate',
      }),
    });
    if (!port) throw new Error('expected fake port');
    port.extractResult = extraction([combined720], CHAPTERS);

    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    expect(port.requests[0]).toMatchObject({
      includeChapters: false,
      chapters: [],
    });
  });

  it('rejects a malformed URL before touching the database', async () => {
    const { manager, store } = setup();

    const outcome = await manager.start({ url: 'nope', ceiling: 1080, container: 'mp4' });
    expect(outcome).toMatchObject({ ok: false, error: { code: 'INVALID_URL' } });
    expect(store.jobs.size).toBe(0);
  });

  it('accepts other public https hosts (yt-dlp decides support)', async () => {
    const { manager, port } = setup();
    if (!port) throw new Error('expected fake port');

    const outcome = await manager.start({
      url: 'https://example.com/watch?v=1',
      ceiling: 1080,
      container: 'mp4',
    });
    expect(outcome).toMatchObject({ ok: true });
    expect((port as any).requests).toHaveLength(1);
  });

  it('refuses to start without the native engine', async () => {
    const { manager } = setup({ port: null });

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome).toMatchObject({ ok: false, error: { code: 'ENGINE_UNAVAILABLE' } });
  });

  it('does not start the engine when the user pauses during extraction', async () => {
    const { manager, store, port } = setup();
    if (!port) throw new Error('expected fake port');
    let release!: () => void;
    port.extractGate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const starting = manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    await flush();
    expect(store.jobs.get('job-1')?.status).toBe('extracting');

    await manager.pause('job-1');
    release();

    const outcome = await starting;
    expect(outcome).toMatchObject({ ok: true, jobId: 'job-1' });
    expect(port.requests).toHaveLength(0);
    expect(store.jobs.get('job-1')?.status).toBe('paused');
  });

  it('returns the existing job for a duplicate active video', async () => {
    const { manager, store } = setup();

    const first = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    const outcome = await manager.start({
      url: 'https://m.facebook.com/watch?v=1&fbclid=abc',
      ceiling: 1080,
      container: 'mp4',
    });

    expect(outcome).toEqual({ ok: true, jobId: first.ok ? first.jobId : '' });
    expect(store.jobs.size).toBe(1);
  });

  it('records an extraction failure instead of leaving a phantom job', async () => {
    const { manager, store, port } = setup();
    if (port) {
      port.extractResult = Object.assign(new Error('extractor exploded'), {
        code: 'VIDEO_UNAVAILABLE',
      });
    }

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome).toMatchObject({ ok: false, error: { code: 'VIDEO_UNAVAILABLE' } });
    expect(store.jobs.get('job-1')).toMatchObject({
      status: 'failed',
      errorCode: 'VIDEO_UNAVAILABLE',
    });
  });

  it('fails when nothing fits under the ceiling', async () => {
    const { manager, store, port } = setup();
    if (port) port.extractResult = extraction([{ ...combined720, height: 2160 }]);

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome).toMatchObject({ ok: false, error: { code: 'NO_FORMAT_BELOW_CEILING' } });
    expect(store.jobs.get('job-1')?.status).toBe('failed');
  });

  it('refuses a split stream when FFmpeg is not in the build', async () => {
    const { manager, store, port } = setup();
    if (port) {
      port.extractResult = extraction([videoOnly720, audioOnly]);
      port.engineInfo = { ...port.engineInfo, ffmpegVersion: null };
    }

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome).toMatchObject({ ok: false, error: { code: 'MERGE_UNAVAILABLE' } });
    expect(store.jobs.get('job-1')?.status).toBe('failed');
  });

  it('asks for both streams when merging is possible', async () => {
    const { manager, port } = setup();
    if (port) port.extractResult = extraction([videoOnly720, audioOnly]);

    const outcome = await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    expect(outcome.ok).toBe(true);
    expect(port?.requests[0]).toMatchObject({
      videoFormatId: 'video-720',
      audioFormatId: 'audio-1',
      container: 'mp4',
    });
  });
});

describe('DownloadManager events', () => {
  it('mirrors progress and persists it', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    port?.emitProgress({
      jobId: 'job-1',
      status: 'downloading',
      downloadedBytes: 50,
      totalBytes: 100,
      speedBytesPerSecond: 10,
      etaSeconds: 5,
    });
    await flush();

    expect(store.jobs.get('job-1')).toMatchObject({
      status: 'downloading',
      downloadedBytes: 50,
      progress: 50,
    });
  });

  it('only marks completed when a published file arrived', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    port?.emitFinished({
      jobId: 'job-1',
      outcome: 'completed',
      file: {
        jobId: 'job-1',
        fileUri: 'content://media/external/video/media/9',
        displayName: 'Sunset clip.mp4',
        fileSize: 1234,
        fileExtension: 'mp4',
        resolution: '1280x720',
        codec: 'h264',
      },
      error: null,
    });
    await flush();

    expect(store.jobs.get('job-1')).toMatchObject({
      status: 'completed',
      progress: 100,
      fileUri: 'content://media/external/video/media/9',
      fileSize: 1234,
      errorCode: null,
    });
  });

  it('stores a failed outcome with its user-facing copy', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    port?.emitFinished({
      jobId: 'job-1',
      outcome: 'failed',
      file: null,
      error: { code: 'DISK_FULL', message: 'ENOSPC', retryable: false },
    });
    await flush();

    const job = store.jobs.get('job-1');
    expect(job?.status).toBe('failed');
    expect(job?.errorCode).toBe('DISK_FULL');
    expect(job?.errorMessage).toBe('There is not enough free space to save this video.');
  });
});

describe('DownloadManager.cancel and retry', () => {
  it('cancels through the port and closes the row', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    await manager.cancel('job-1');

    expect(port?.cancelled).toEqual(['job-1']);
    expect(store.jobs.get('job-1')?.status).toBe('cancelled');
  });

  it('retries a failed job from its original URL (resumes same job)', async () => {
    const { manager, store } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    await store.updateJob(
      'job-1',
      { status: 'failed', errorCode: 'RATE_LIMITED' },
      2_000,
    );

    const outcome = await manager.retry('job-1');

    expect(outcome).toMatchObject({ ok: true, jobId: 'job-1' });
    // The stored source URL is the normalised form, not the pasted one.
    expect(store.jobs.get('job-1')?.sourceUrl).toBe('https://facebook.com/watch?v=1');
    expect(store.jobs.get('job-1')?.targetQuality).toBe('1080');
  });

  it('resumes a paused job with its persisted bytes and progress', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    await store.updateJob(
      'job-1',
      { status: 'paused', progress: 42, downloadedBytes: 1_500 },
      2_000,
    );

    const outcome = await manager.resume('job-1');

    expect(outcome).toMatchObject({ ok: true, jobId: 'job-1' });
    expect(port?.requests.at(-1)).toMatchObject({ jobId: 'job-1', resumeBytes: 1_500 });
    expect(store.jobs.get('job-1')).toMatchObject({
      status: 'downloading',
      progress: 42,
      downloadedBytes: 1_500,
    });
  });

  it('does not retry a job that is still running', async () => {
    const { manager } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });

    const outcome = await manager.retry('job-1');
    expect(outcome).toMatchObject({ ok: false, error: { code: 'DUPLICATE_JOB' } });
  });
});

describe('DownloadManager.reconcile', () => {
  it('marks a job the worker no longer owns as paused/interrupted for resume', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    if (port) port.snapshot = null;

    await manager.reconcile();

    expect(store.jobs.get('job-1')).toMatchObject({
      status: 'paused',
      errorCode: 'INTERRUPTED',
    });
  });

  it('syncs the row to a status the worker still reports', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    if (port) port.snapshot = { jobId: 'job-1', status: 'merging' };

    await manager.reconcile();

    expect(store.jobs.get('job-1')?.status).toBe('merging');
  });
});

describe('DownloadManager.deleteVideo', () => {
  it('deletes through the port before removing the row', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    await store.updateJob(
      'job-1',
      {
        status: 'completed',
        fileUri: 'content://media/external/video/media/9',
        fileSize: 1234,
        completedAt: 3_000,
      },
      3_000,
    );

    const job = await store.findById('job-1');
    await manager.deleteVideo(job!);

    expect(port?.deleted).toEqual(['content://media/external/video/media/9']);
    expect(store.jobs.has('job-1')).toBe(false);
  });

  it('keeps the row when the file is already gone', async () => {
    const { manager, store, port } = setup();
    await manager.start({ url: FACEBOOK_URL, ceiling: 1080, container: 'mp4' });
    await store.updateJob(
      'job-1',
      { status: 'completed', fileUri: 'content://gone', fileSize: 1 },
      3_000,
    );
    if (port) port.deleteResult = false;

    const job = await store.findById('job-1');
    await expect(manager.deleteVideo(job!)).rejects.toThrow(/no longer in your gallery/);
    expect(store.jobs.has('job-1')).toBe(true);
  });
});


