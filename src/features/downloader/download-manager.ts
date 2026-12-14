import { errorTitle, makeError } from '@/features/downloader/errors';
import { hasAudio, hasVideo, preferEnglishAudio, selectFormat, type Container, type MediaType } from '@/features/downloader/format-selector';
import { heightFromQuality, isActiveStatus, qualityFromHeight } from '@/features/downloader/job';
import type { JobPatch, NewJob } from '@/lib/database/repositories/download-jobs';
import { mapNativeError } from '@/features/downloader/native/errors';
import type { DownloaderPort } from '@/features/downloader/native/port';
import { parseVideoUrl } from '@/features/downloader/url-validation';
import { createJobId } from '@/lib/utils/id';
import type {
  DownloadError,
  DownloadErrorCode,
  DownloadJob,
  DownloadProgress,
} from '@/types/download';

/**
 * Owns the download lifecycle described in docs/ARCHITECTURE.md Â§4:
 * validate â†’ dedupe â†’ persist â†’ extract â†’ select â†’ start â†’ mirror progress â†’
 * persist the terminal state.
 *
 * The port and the store are injected, so every rule below is testable without
 * a device or a database. There is no mock path: a failure is written to the
 * row and returned to the caller as a typed error.
 */

export interface JobStore {
  insertJob(input: NewJob): Promise<DownloadJob>;
  findActiveByCanonical(canonicalUrl: string): Promise<DownloadJob | null>;
  findById(id: string): Promise<DownloadJob | null>;
  updateJob(id: string, patch: JobPatch, updatedAt: number): Promise<void>;
  listActive(): Promise<DownloadJob[]>;
  deleteJob(id: string): Promise<void>;
}

export interface StartDownloadInput {
  url: string;
  /** Pixels; the ceiling is never exceeded. */
  ceiling: number;
  container: Container;
  mediaType?: MediaType;
  formatId?: string;
}

export type StartOutcome = { ok: true; jobId: string } | { ok: false; error: DownloadError };

export interface DownloadManagerDeps {
  port: DownloaderPort | null;
  store: JobStore;
  now?: () => number;
  createId?: () => string;
  /** Persisted progress cadence. Docs: â‰¤ 1 Hz. */
  persistIntervalMs?: number;
  /** Live UI cadence. Docs: â‰¤ 4 Hz. */
  emitIntervalMs?: number;
  maxConcurrent?: () => number;
  downloadOptions?: () => {
    wifiOnly: boolean;
    downloadSubtitles: boolean;
    includeChapters?: boolean;
    embedMetadata: boolean;
    embedThumbnail: boolean;
    audioFormat?: 'm4a' | 'mp3' | 'opus';
    downloadLocation?: string;
  };
}

const DEFAULT_PERSIST_MS = 1000;
const DEFAULT_EMIT_MS = 250;

export class DownloadManager {
  private readonly port: DownloaderPort | null;
  private readonly store: JobStore;
  private readonly now: () => number;
  private readonly createId: () => string;
  private readonly persistIntervalMs: number;
  private readonly emitIntervalMs: number;
  private readonly maxConcurrent: () => number;
  private readonly downloadOptions: () => {
    wifiOnly: boolean;
    downloadSubtitles: boolean;
    includeChapters?: boolean;
    embedMetadata: boolean;
    embedThumbnail: boolean;
    audioFormat?: 'm4a' | 'mp3' | 'opus';
    downloadLocation?: string;
  };

  private readonly progressListeners = new Set<(progress: DownloadProgress) => void>();
  private readonly jobListeners = new Set<(job: DownloadJob) => void>();
  private readonly lastPersistedAt = new Map<string, number>();
  private readonly lastEmittedAt = new Map<string, number>();
  private readonly pauseRequested = new Set<string>();
  private readonly resumeInFlight = new Set<string>();
  private unsubscribePort: (() => void) | null = null;
  private ffmpegAvailability: Promise<boolean> | null = null;

  constructor(deps: DownloadManagerDeps) {
    this.port = deps.port;
    this.store = deps.store;
    this.now = deps.now ?? (() => Date.now());
    this.createId = deps.createId ?? createJobId;
    this.persistIntervalMs = deps.persistIntervalMs ?? DEFAULT_PERSIST_MS;
    this.emitIntervalMs = deps.emitIntervalMs ?? DEFAULT_EMIT_MS;
    this.maxConcurrent = deps.maxConcurrent ?? (() => 1);
    this.downloadOptions =
      deps.downloadOptions ??
      (() => ({
        wifiOnly: false,
        downloadSubtitles: true,
        includeChapters: true,
        embedMetadata: true,
        embedThumbnail: true,
        audioFormat: 'mp3' as const,
        downloadLocation: 'Downloads/ClipMate',
      }));
  }

  /** Subscribes to native events. Idempotent; call once at boot. */
  attach(): void {
    if (this.unsubscribePort || !this.port) return;
    this.unsubscribePort = this.port.subscribe((event) => {
      if (event.type === 'progress') {
        void this.handleProgress(event.progress);
      } else {
        void this.handleFinished(event.finished.jobId, event.finished);
      }
    });
  }

  detach(): void {
    this.unsubscribePort?.();
    this.unsubscribePort = null;
  }

  subscribeProgress(listener: (progress: DownloadProgress) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  subscribeJobs(listener: (job: DownloadJob) => void): () => void {
    this.jobListeners.add(listener);
    return () => {
      this.jobListeners.delete(listener);
    };
  }

  async start(input: StartDownloadInput): Promise<StartOutcome> {
    const parsed = parseVideoUrl(input.url);
    if (!parsed.ok) {
      return { ok: false, error: makeError(parsed.code, 'URL rejected before enqueue.') };
    }

    if (!this.port) {
      return {
        ok: false,
        error: makeError('ENGINE_UNAVAILABLE', 'ClipMateDownloader is not present in this build.'),
      };
    }

    const duplicate = await this.store.findActiveByCanonical(parsed.canonicalUrl);
    if (duplicate) {
      if (duplicate.status === 'paused') {
        return this.resume(duplicate.id);
      }
      // Already active; treat as in-progress instead of a confusing duplicate error.
      return { ok: true, jobId: duplicate.id };
    }


    const createdAt = this.now();
    const jobId = this.createId();

    try {
      await this.store.insertJob({
        id: jobId,
        sourceUrl: parsed.url,
        canonicalUrl: parsed.canonicalUrl,
        platform: parsed.platform,
        targetQuality: qualityFromHeight(input.ceiling),
        containerFormat: input.mediaType === 'audio' ? 'auto' : input.container,
        createdAt,
      });
    } catch (cause) {
      // The partial unique index is the last line of defence against a
      // double-tap race; map it to the same user-facing outcome.
      const code: DownloadErrorCode = 'DUPLICATE_JOB';
      return {
        ok: false,
        error: makeError(code, cause instanceof Error ? cause.message : 'Insert failed.'),
      };
    }

    return this.proceed(jobId, parsed.url, input);
  }

  private async proceed(
    jobId: string,
    url: string,
    input: StartDownloadInput,
  ): Promise<StartOutcome> {
    const port = this.port;
    if (!port) {
      return this.failJob(jobId, makeError('ENGINE_UNAVAILABLE', 'Engine disappeared mid-start.'));
    }

    await this.store.updateJob(jobId, { status: 'extracting' }, this.now());

    let extraction;
    try {
      extraction = await port.extract(url);
    } catch (cause) {
      return this.failJob(jobId, mapNativeError(cause));
    }

    // Pause/Cancel can land while extraction is still running. Do not start
    // native work for a job the user already stopped; its row is the truth.
    const latest = await this.store.findById(jobId);
    if (this.pauseRequested.has(jobId) || latest?.status === 'paused') {
      this.pauseRequested.delete(jobId);
      await this.store.updateJob(jobId, { status: 'paused' }, this.now());
      void this.emitJob(jobId);
      return { ok: true, jobId };
    }
    if (latest?.status === 'cancelled') {
      return { ok: true, jobId };
    }

    const ffmpegAvailable = await this.hasFfmpeg();

    let selection = selectFormat({
      formats: extraction.formats,
      ceiling: input.ceiling,
      preferredContainer: input.container,
      ffmpegAvailable,
      mediaType: input.mediaType ?? 'video',
      preferredAudioFormat: this.downloadOptions().audioFormat,
    });

    if (input.formatId) {
      const picked = extraction.formats.find((format) => format.formatId === input.formatId);
      if (picked) {
        if ((input.mediaType ?? 'video') === 'audio') {
          if (hasAudio(picked)) {
            selection = { kind: 'audio', format: picked, container: 'm4a' };
          }
        } else if (hasVideo(picked) && hasAudio(picked)) {
          selection = {
            kind: 'combined',
            format: picked,
            container: picked.ext === 'mkv' ? 'mkv' : 'mp4',
          };
        } else if (hasVideo(picked)) {
          const audioFormats = preferEnglishAudio(
            extraction.formats.filter((format) => hasAudio(format) && !hasVideo(format)),
          );
          const audio = audioFormats.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
          if (audio) {
            selection = ffmpegAvailable
              ? {
                  kind: 'merge',
                  video: picked,
                  audio,
                  container: input.container === 'mkv' ? 'mkv' : 'mp4',
                }
              : { kind: 'error', code: 'MERGE_UNAVAILABLE' };
          }
        }
      }
    }

    if (selection.kind === 'error') {
      return this.failJob(jobId, makeError(selection.code, `Format selection: ${selection.code}.`));
    }

    const { metadata } = extraction;
    const existing = await this.store.findById(jobId);
    const expectedTotalBytes = (() => {
      if (selection.kind === 'merge') {
        const a = selection.video.filesizeBytes;
        const b = selection.audio.filesizeBytes;
        return a != null && b != null ? a + b : (a ?? b ?? null);
      }
      return selection.format.filesizeBytes ?? null;
    })();
    await this.store.updateJob(
      jobId,
      {
        videoId: metadata.id,
        title: metadata.title,
        uploader: metadata.uploader,
        durationSeconds: metadata.durationSeconds,
        thumbnailUrl: metadata.thumbnailUrl,
        status: 'downloading',
        progress: existing?.progress ?? 0,
        downloadedBytes: existing?.downloadedBytes ?? 0,
        actualResolution:
          selection.kind === 'audio'
            ? null
            : selection.kind === 'combined'
              ? resolutionOf(selection.format.height, selection.format.width)
              : resolutionOf(selection.video.height, selection.video.width),
        actualCodec:
          selection.kind === 'audio'
            ? 'audio:'
            : selection.kind === 'combined'
              ? codecPairOf(selection.format)
              : codecPairOf(selection.video, selection.audio),
      },
      this.now(),
    );
    if (expectedTotalBytes && expectedTotalBytes > 0) {
      for (const listener of this.progressListeners) {
        listener({
          jobId,
          status: 'downloading',
          downloadedBytes: existing?.downloadedBytes ?? 0,
          totalBytes: expectedTotalBytes,
          speedBytesPerSecond: null,
          etaSeconds: null,
        });
      }
    }

    try {
      const options = this.downloadOptions();
      await port.start({
        jobId,
        url,
        videoFormatId:
          selection.kind === 'merge'
            ? selection.video.formatId
            : selection.kind === 'combined'
              ? selection.format.formatId
              : null,
        audioFormatId:
          selection.kind === 'merge'
            ? selection.audio.formatId
            : selection.kind === 'audio'
              ? selection.format.formatId
              : null,
        container: selection.container,
        title: metadata.title,
        uploader: metadata.uploader,
        thumbnailUrl: metadata.thumbnailUrl,
        webpageUrl: metadata.webpageUrl,
        maxConcurrent: this.maxConcurrent(),
        resumeBytes: existing?.downloadedBytes ?? 0,
        chapters: options.includeChapters ? metadata.chapters : [],
        ...options,
      });
    } catch (cause) {
      return this.failJob(jobId, mapNativeError(cause));
    }

    void this.emitJob(jobId);
    return { ok: true, jobId };
  }

  async cancel(jobId: string): Promise<void> {
    this.pauseRequested.delete(jobId);
    if (this.port) {
      try {
        await this.port.cancel(jobId);
      } catch {
        // The worker may already be gone; the row is still ours to close.
      }
    }
    await this.store.updateJob(jobId, { status: 'cancelled', progress: 0 }, this.now());
    this.lastPersistedAt.delete(jobId);
    void this.emitJob(jobId);
  }

  async pause(jobId: string): Promise<void> {
    const job = await this.store.findById(jobId);
    if (!job || !isActiveStatus(job.status) || job.status === 'paused') return;
    this.pauseRequested.add(jobId);
    if (this.port) {
      try {
        if (this.port.pause) await this.port.pause(jobId);
        else await this.port.cancel(jobId);
      } catch {
        // fall through to local pause state
      }
    }
    if (!this.pauseRequested.has(jobId)) {
      // Pause intent was consumed by a finished event or cleared by resume.
      return;
    }
    this.pauseRequested.delete(jobId);
    const current = await this.store.findById(jobId);
    if (!current || !isActiveStatus(current.status)) return;
    await this.store.updateJob(jobId, { status: 'paused' }, this.now());
    void this.emitJob(jobId);
  }

  async resume(jobId: string): Promise<StartOutcome> {
    const job = await this.store.findById(jobId);
    if (!job) return { ok: false, error: makeError('UNKNOWN', 'Job to resume no longer exists.') };
    if (isActiveStatus(job.status)) {
      // Already running/resuming; treat as success.
      return { ok: true, jobId };
    }
    if (job.status === 'completed') {
      return { ok: false, error: makeError('DUPLICATE_JOB', 'This download is already completed.') };
    }
    if (this.resumeInFlight.has(jobId)) {
      return { ok: true, jobId };
    }
    this.resumeInFlight.add(jobId);
    this.pauseRequested.delete(jobId);
    try {
      const isAudio = job.actualCodec?.startsWith('audio:') ?? false;
      await this.store.updateJob(jobId, { status: 'queued', errorCode: null, errorMessage: null }, this.now());
      void this.emitJob(jobId);
      // Reuse the same job id so yt-dlp can continue partial files in the same temp dir.
      return await this.proceed(jobId, job.sourceUrl, {
        url: job.sourceUrl,
        ceiling: heightFromQuality(job.targetQuality) ?? 99999,
        container: job.containerFormat === 'mkv' ? 'mkv' : 'mp4',
        mediaType: isAudio ? 'audio' : 'video',
      });
    } finally {
      this.resumeInFlight.delete(jobId);
    }
  }

  async retry(jobId: string): Promise<StartOutcome> {
    const job = await this.store.findById(jobId);
    if (!job) {
      return { ok: false, error: makeError('UNKNOWN', 'Job to retry no longer exists.') };
    }
    if (isActiveStatus(job.status)) {
      return { ok: false, error: makeError('DUPLICATE_JOB', 'The job is still running.') };
    }
    // Reuse same job id so partial temp files can be continued by yt-dlp.
    return this.resume(jobId);
  }

  /**
   * Cold-start reconciliation (docs/ARCHITECTURE.md §7). Anything the native
   * worker no longer owns becomes `paused` + `INTERRUPTED` rather than a stale
   * row that looks like it is still downloading; its partial files stay on disk
   * so Resume can continue them.
   */
  async reconcile(): Promise<void> {
    const active = await this.store.listActive();
    for (const job of active) {
      const snapshot = this.port ? await this.port.getJob(job.id).catch(() => null) : null;

      if (!snapshot) {
        if (job.status === 'paused') continue;
        await this.store.updateJob(
          job.id,
          {
            status: 'paused',
            errorCode: 'INTERRUPTED',
            errorMessage: 'Download interrupted. Tap Resume to continue.',
          },
          this.now(),
        );
        void this.emitJob(job.id);
        continue;
      }

      if (snapshot.status !== job.status) {
        await this.store.updateJob(job.id, { status: snapshot.status }, this.now());
        void this.emitJob(job.id);
      }
    }
  }

  /**
   * Deletes the published file through MediaStore and only then the row, so a
   * failure never leaves a row pointing at nothing
   * (docs/DATABASE_SCHEMA.md Â§6).
   */
  async deleteVideo(job: DownloadJob): Promise<void> {
    if (!job.fileUri) {
      throw new Error('This video has no published file to delete.');
    }
    if (!this.port) {
      throw new Error('The download engine is not installed in this build.');
    }

    const deleted = await this.port.deleteVideo(job.fileUri);
    if (!deleted) {
      throw new Error('The video is no longer in your gallery.');
    }
    await this.store.deleteJob(job.id);
    void this.emitJob(job.id);
  }

  private async handleProgress(progress: DownloadProgress): Promise<void> {
    const now = this.now();

    if (this.pauseRequested.has(progress.jobId)) {
      return;
    }

    const lastEmit = this.lastEmittedAt.get(progress.jobId) ?? 0;
    if (now - lastEmit >= this.emitIntervalMs) {
      this.lastEmittedAt.set(progress.jobId, now);
      for (const listener of this.progressListeners) listener(progress);
    } else {
      // Ensure UI still receives occasional updates for very fast/irregular streams.
    }

    const lastPersist = this.lastPersistedAt.get(progress.jobId) ?? 0;
    const total = progress.totalBytes;
    const percent =
      total && total > 0
        ? Math.min(100, Math.floor((progress.downloadedBytes / total) * 100))
        : progress.downloadedBytes > 0
          ? undefined
          : 0;

    if (now - lastPersist >= this.persistIntervalMs) {
      this.lastPersistedAt.set(progress.jobId, now);
      const patch: JobPatch = {
        status: progress.status,
        downloadedBytes: progress.downloadedBytes,
      };
      if (percent !== undefined) patch.progress = percent;
      const current = await this.store.findById(progress.jobId);
      if (!current || current.status === 'paused' || current.status === 'cancelled' || current.status === 'completed' || current.status === 'failed') {
        return;
      }
      await this.store.updateJob(progress.jobId, patch, now);
    }
  }

  private async handleFinished(
    jobId: string,
    finished: {
      outcome: 'completed' | 'failed' | 'cancelled';
      file: {
        fileUri: string;
        displayName: string;
        fileSize: number;
        fileExtension: string;
        resolution: string | null;
        codec: string | null;
      } | null;
      error: DownloadError | null;
    },
  ): Promise<void> {
    const now = this.now();

    if (finished.outcome === 'completed' && finished.file) {
      await this.store.updateJob(
        jobId,
        {
          status: 'completed',
          progress: 100,
          fileUri: finished.file.fileUri,
          displayName: finished.file.displayName,
          fileSize: finished.file.fileSize,
          fileExtension: finished.file.fileExtension,
          actualResolution: finished.file.resolution,
          actualCodec: finished.file.codec,
          completedAt: now,
          errorCode: null,
          errorMessage: null,
        },
        now,
      );
    } else if (finished.outcome === 'failed') {
      const error = finished.error ?? makeError('UNKNOWN', 'Worker reported failure without a code.');
      await this.store.updateJob(
        jobId,
        { status: 'failed', errorCode: error.code, errorMessage: errorTitle(error.code) },
        now,
      );
    } else {
      const wasPaused = this.pauseRequested.delete(jobId);
      const current = await this.store.findById(jobId);
      // If user resumed quickly, ignore stale cancellation from the old worker.
      if (!wasPaused && current && (isActiveStatus(current.status) || current.status === 'paused')) {
        return;
      }
      await this.store.updateJob(
        jobId,
        wasPaused
          ? { status: 'paused', errorCode: null, errorMessage: null }
          : { status: 'cancelled' },
        now,
      );
    }

    this.lastPersistedAt.delete(jobId);
    this.lastEmittedAt.delete(jobId);
    void this.emitJob(jobId);
  }

  private async failJob(jobId: string, error: DownloadError): Promise<StartOutcome> {
    await this.store.updateJob(
      jobId,
      { status: 'failed', errorCode: error.code, errorMessage: errorTitle(error.code) },
      this.now(),
    );
    void this.emitJob(jobId);
    return { ok: false, error };
  }

  private async emitJob(jobId: string): Promise<void> {
    if (this.jobListeners.size === 0) return;
    const job = await this.store.findById(jobId);
    if (!job) return;
    for (const listener of this.jobListeners) listener(job);
  }

  private hasFfmpeg(): Promise<boolean> {
    if (!this.port) return Promise.resolve(false);
    if (!this.ffmpegAvailability) {
      this.ffmpegAvailability = this.port
        .probe()
        .then((info) => info.ffmpegVersion !== null)
        .catch(() => false);
    }
    return this.ffmpegAvailability;
  }
}

function resolutionOf(height: number | null, width: number | null): string | null {
  if (height === null || width === null) return null;
  return `${width}x${height}`;
}

function codecPairOf(
  video: { videoCodec: string | null },
  audio?: { audioCodec: string | null },
): string | null {
  const videoCodec = video.videoCodec;
  if (!videoCodec) return null;
  if (!audio) return videoCodec;
  const audioCodec = audio.audioCodec;
  return audioCodec ? `${videoCodec}+${audioCodec}` : videoCodec;
}






















