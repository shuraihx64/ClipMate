import { requireOptionalNativeModule } from 'expo-modules-core';

import { mapNativeError } from '@/features/downloader/native/errors';
import type {
  DownloaderPort,
  EngineInfo,
  NativeJobSnapshot,
  NotificationKind,
  PortEvent,
  StartRequest,
} from '@/features/downloader/native/port';
import {
  deletedSchema,
  engineInfoSchema,
  jobSnapshotSchema,
  parseExtracted,
  parseFinished,
  parseProgress,
  startResultSchema,
} from '@/features/downloader/native/schemas';

/**
 * The only place the native downloader is touched. Screens, hooks and stores
 * import this module, never the native one (RULES.md Â§5.2).
 *
 * The module is optional so a JS-only build still runs; when it is absent
 * `isEngineAvailable()` returns false and the UI says so instead of pretending
 * a download is happening.
 */

export type {
  EngineInfo,
  NativeJobSnapshot,
  NotificationKind,
  PortEvent,
  StartRequest,
} from '@/features/downloader/native/port';
export { mapNativeError } from '@/features/downloader/native/errors';

interface NativeDownloaderModule {
  probe(): Promise<unknown>;
  extract(url: string): Promise<unknown>;
  start(request: StartRequest): Promise<unknown>;
  cancel(jobId: string): Promise<void>;
  pause?(jobId: string): Promise<void>;
  getJob(jobId: string): Promise<unknown>;
  deleteVideo(fileUri: string): Promise<unknown>;
  notifyResult?(title: string, body: string, kind: NotificationKind): Promise<void>;
  consumeSharedUrl(): Promise<string | null>;
  addListener(eventName: 'onProgress', listener: (event: unknown) => void): { remove(): void };
  addListener(eventName: 'onFinished', listener: (event: unknown) => void): { remove(): void };
  addListener(eventName: 'onSharedUrl', listener: (event: unknown) => void): { remove(): void };
}

const nativeModule = requireOptionalNativeModule<NativeDownloaderModule>('ClipMateDownloader');

export function isEngineAvailable(): boolean {
  return nativeModule !== null;
}

function createNativePort(module: NativeDownloaderModule): DownloaderPort {
  return {
    async probe(): Promise<EngineInfo> {
      return engineInfoSchema.parse(await module.probe());
    },
    async extract(url: string) {
      return parseExtracted(await module.extract(url));
    },
    async start(request: StartRequest) {
      return startResultSchema.parse(await module.start(request));
    },
    async cancel(jobId: string): Promise<void> {
      await module.cancel(jobId);
    },
    async pause(jobId: string): Promise<void> {
      if (module.pause) await module.pause(jobId);
      else await module.cancel(jobId);
    },
    async getJob(jobId: string): Promise<NativeJobSnapshot | null> {
      const payload = await module.getJob(jobId);
      return payload === null ? null : jobSnapshotSchema.parse(payload);
    },
    async deleteVideo(fileUri: string): Promise<boolean> {
      return deletedSchema.parse(await module.deleteVideo(fileUri)).deleted;
    },
    async notifyResult(title: string, body: string, kind: NotificationKind): Promise<void> {
      if (module.notifyResult) await module.notifyResult(title, body, kind);
    },
    subscribe(listener: (event: PortEvent) => void): () => void {
      const progress = module.addListener('onProgress', (event: unknown) => {
        listener({ type: 'progress', progress: parseProgress(event) });
      });
      const finished = module.addListener('onFinished', (event: unknown) => {
        listener({ type: 'finished', finished: parseFinished(event) });
      });
      return () => {
        progress.remove();
        finished.remove();
      };
    },
  };
}

/** `null` when the engine is not part of this build. */
export const nativePort: DownloaderPort | null = nativeModule
  ? createNativePort(nativeModule)
  : null;

export async function probeEngine(): Promise<EngineInfo | null> {
  return nativePort ? nativePort.probe() : null;
}

export async function extractMedia(url: string) {
  if (!nativePort) {
    throw new Error('ENGINE_UNAVAILABLE');
  }
  return nativePort.extract(url);
}

export async function consumeSharedUrl(): Promise<string | null> {
  if (!nativeModule) return null;
  try {
    return await nativeModule.consumeSharedUrl();
  } catch {
    return null;
  }
}

export function subscribeSharedUrl(listener: (url: string) => void): () => void {
  if (!nativeModule) return () => {};
  const sub = nativeModule.addListener('onSharedUrl', (event: unknown) => {
    if (event && typeof event === 'object' && 'url' in event) {
      const url = (event as { url?: unknown }).url;
      if (typeof url === 'string' && url.length > 0) {
        listener(url);
      }
    }
  });
  return () => sub.remove();
}

export { mapNativeError as toDownloadError };


