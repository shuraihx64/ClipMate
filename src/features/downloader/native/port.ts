import type {
  DownloadFinished,
  DownloadProgress,
  ExtractedVideo,
  JobStatus,
} from '@/types/download';

/**
 * The contract the download manager programs against. The real implementation
 * lives in `native/index.ts`; tests inject a fake. Types only — nothing here
 * touches the native runtime.
 */

export interface EngineInfo {
  pythonVersion: string;
  ytdlpVersion: string;
  ffmpegVersion: string | null;
}

export interface StartRequest {
  jobId: string;
  url: string;
  /** Extraction-scoped tokens from the immediately preceding `extract`. */
  videoFormatId: string;
  audioFormatId: string | null;
  container: 'mp4' | 'mkv';
  /** Used for the temporary file name only; sanitised natively. */
  title: string;
  /** Enforced by the Kotlin executor. */
  maxConcurrent: number;
}

export type PortEvent =
  | { type: 'progress'; progress: DownloadProgress }
  | { type: 'finished'; finished: DownloadFinished };

export interface NativeJobSnapshot {
  jobId: string;
  status: JobStatus;
}

export interface DownloaderPort {
  probe(): Promise<EngineInfo>;
  extract(url: string): Promise<ExtractedVideo>;
  start(request: StartRequest): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
  /** `null` when the worker no longer owns the job (process died, app updated). */
  getJob(jobId: string): Promise<NativeJobSnapshot | null>;
  /** Deletes through MediaStore. Resolves `false` if the URI no longer exists. */
  deleteVideo(fileUri: string): Promise<boolean>;
  subscribe(listener: (event: PortEvent) => void): () => void;
}
