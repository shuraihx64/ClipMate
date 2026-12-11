import { create } from 'zustand';

import type { AppSettings, ContainerFormat, QualityCeiling } from '@/types/download';

/**
 * Mirror of `app_settings` (docs/ARCHITECTURE.md Â§5). SQLite owns the value;
 * this store is hydrated at boot and updated only after a successful write, or
 * optimistically by `useSettingsActions` which reverts on failure.
 */

export interface SettingsState {
  /** Preferred max video height in pixels. 0 = Best (highest available). */
  ceiling: number;
  /** Preferred audio bitrate tier. */
  audioQuality: 'best' | '320' | '192' | '128' | '64';
  /** Preferred audio container/format. */
  audioFormat: 'm4a' | 'mp3' | 'opus';
  container: 'mp4' | 'mkv';
  wifiOnly: boolean;
  downloadSubtitles: boolean;
  includeChapters: boolean;
  embedMetadata: boolean;
  embedThumbnail: boolean;
  maxConcurrentDownloads: 1 | 2 | 3;
  downloadLocation: string;
  hydrated: boolean;

  applySettings: (settings: AppSettings) => void;
  applyCeiling: (height: number) => void;
  applyAudioQuality: (value: 'best' | '320' | '192' | '128' | '64') => void;
  applyAudioFormat: (value: 'm4a' | 'mp3' | 'opus') => void;
  applyContainer: (container: 'mp4' | 'mkv') => void;
  applyWifiOnly: (enabled: boolean) => void;
  applyDownloadSubtitles: (enabled: boolean) => void;
  applyIncludeChapters: (enabled: boolean) => void;
  applyEmbedMetadata: (enabled: boolean) => void;
  applyEmbedThumbnail: (enabled: boolean) => void;
  applyMaxConcurrentDownloads: (count: 1 | 2 | 3) => void;
  applyDownloadLocation: (location: string) => void;
}

export const DEFAULT_CEILING = 720;
export const DEFAULT_CONTAINER: 'mp4' | 'mkv' = 'mp4';
export const DEFAULT_DOWNLOAD_LOCATION = 'Downloads/ClipMate';

export function normalizeDownloadLocation(location: string | null | undefined): string {
  const value = (location ?? '').trim();
  if (!value) return DEFAULT_DOWNLOAD_LOCATION;
  // Migrate old default to the new Downloads base (native splits into /Video and /Audio).
  if (value.replace(/\\/g, '/').toLowerCase() === 'movies/clipmate') return DEFAULT_DOWNLOAD_LOCATION;
  return value;
}

export const CEILING_OPTIONS = [2160, 1440, 1080, 720, 480, 360] as const;

export const CONTAINER_OPTIONS: readonly { value: 'mp4' | 'mkv'; label: string }[] = [
  { value: 'mp4', label: 'MP4' },
  { value: 'mkv', label: 'MKV' },
];

export const CONCURRENCY_OPTIONS: readonly { value: 1 | 2 | 3; label: string }[] = [
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
];

const HEIGHT_TO_QUALITY: Record<number, QualityCeiling> = {
  0: 'best',
  360: '360',
  480: '480',
  720: '720',
  1080: '1080',
  1440: '1440',
  2160: '2160',
};

export function qualityFromCeiling(height: number): QualityCeiling {
  return HEIGHT_TO_QUALITY[height] ?? 'best';
}

export function containerPreference(container: 'mp4' | 'mkv'): ContainerFormat {
  return container;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  ceiling: DEFAULT_CEILING,
  audioQuality: '128',
  audioFormat: 'mp3',
  container: DEFAULT_CONTAINER,
  wifiOnly: false,
  downloadSubtitles: true,
  includeChapters: true,
  embedMetadata: true,
  embedThumbnail: true,
  maxConcurrentDownloads: 1,
  downloadLocation: 'Downloads/ClipMate',
  hydrated: false,

  applySettings: (settings) =>
    set({
      ceiling: settings.videoQuality === 'best' ? 0 : (Number(settings.videoQuality) || DEFAULT_CEILING),
      audioQuality: ((settings as any).audioQuality ?? '128') as 'best' | '320' | '192' | '128' | '64',
      audioFormat: ((settings as any).audioFormat ?? 'mp3') as 'm4a' | 'mp3' | 'opus',
      container: settings.containerFormat === 'mkv' ? 'mkv' : 'mp4',
      wifiOnly: settings.wifiOnly,
      downloadSubtitles: settings.downloadSubtitles,
      includeChapters: (settings as any).includeChapters ?? true,
      embedMetadata: settings.embedMetadata,
      embedThumbnail: settings.embedThumbnail,
      maxConcurrentDownloads: settings.maxConcurrentDownloads,
      downloadLocation: normalizeDownloadLocation(settings.downloadLocation),
      hydrated: true,
    }),
  applyCeiling: (height) => set({ ceiling: height }),
  applyAudioQuality: (audioQuality) => set({ audioQuality }),
  applyAudioFormat: (audioFormat) => set({ audioFormat }),
  applyContainer: (container) => set({ container }),
  applyWifiOnly: (wifiOnly) => set({ wifiOnly }),
  applyDownloadSubtitles: (downloadSubtitles) => set({ downloadSubtitles }),
  applyIncludeChapters: (includeChapters) => set({ includeChapters }),
  applyEmbedMetadata: (embedMetadata) => set({ embedMetadata }),
  applyEmbedThumbnail: (embedThumbnail) => set({ embedThumbnail }),
  applyMaxConcurrentDownloads: (maxConcurrentDownloads) => set({ maxConcurrentDownloads }),
  applyDownloadLocation: (downloadLocation) => set({ downloadLocation }),
}));






