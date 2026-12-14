import type {
  DownloadFinished,
  DownloadProgress,
  ExtractedVideo,
  JobStatus,
} from '@/types/download';

/**
 * The contract the download manager programs against. The real implementation
 * lives in `native/index.ts`; tests inject a fake. Types only â€” nothing here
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
  videoFormatId: string | null;
  audioFormatId: string | null;
  container: 'mp4' | 'mkv' | 'm4a';
  audioFormat?: 'm4a' | 'mp3' | 'opus';
  /** Relative MediaStore base folder, e.g. Download/ClipMate (native splits Video/Audio). */
  downloadLocation?: string;
  /** Used for the temporary file name only; sanitised natively. */
  title: string;
  uploader?: string | null;
  thumbnailUrl?: string | null;
  webpageUrl?: string | null;
  /** Enforced by the Kotlin executor. */
  maxConcurrent: number;
  /**
   * Bytes already downloaded for this job (resume/retry). Used only to seed the
   * live progress state so a resumed job does not flash back to zero while the
   * partial files are being re-opened.
   */
  resumeBytes?: number;
  wifiOnly?: boolean;
  downloadSubtitles?: boolean;
  includeChapters?: boolean;
  embedMetadata?: boolean;
  embedThumbnail?: boolean;
  chapters?: Array<{ startTime: number; endTime: number; title: string }>;
}

export type PortEvent =
  | { type: 'progress'; progress: DownloadProgress }
  | { type: 'finished'; finished: DownloadFinished };

export interface NativeJobSnapshot {
  jobId: string;
  status: JobStatus;
}

/**
 * Which result icon a notification shows. Mirrors the drawables in
 * `android/app/src/main/res/drawable/notification_*.xml`: tick, cross, exclamation.
 */
export type NotificationKind = 'success' | 'error' | 'warning';

export interface DownloaderPort {
  probe(): Promise<EngineInfo>;
  extract(url: string): Promise<ExtractedVideo>;
  start(request: StartRequest): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
  pause?(jobId: string): Promise<void>;
  /** `null` when the worker no longer owns the job (process died, app updated). */
  getJob(jobId: string): Promise<NativeJobSnapshot | null>;
  /** Deletes through MediaStore. Resolves `false` if the URI no longer exists. */
  deleteVideo(fileUri: string): Promise<boolean>;
  notifyResult?(title: string, body: string, kind: NotificationKind): Promise<void>;
  subscribe(listener: (event: PortEvent) => void): () => void;
}





