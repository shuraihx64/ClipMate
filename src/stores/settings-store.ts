import { create } from 'zustand';

import type { AppSettings, ContainerFormat, QualityCeiling } from '@/types/download';

/**
 * Mirror of `app_settings` (docs/ARCHITECTURE.md §5). SQLite owns the value;
 * this store is hydrated at boot and updated only after a successful write, or
 * optimistically by `useSettingsActions` which reverts on failure.
 */

export interface SettingsState {
  /** Maximum video height in pixels. A ceiling, never a target. */
  ceiling: number;
  container: 'mp4' | 'mkv';
  wifiOnly: boolean;
  maxConcurrentDownloads: 1 | 2 | 3;
  hydrated: boolean;

  applySettings: (settings: AppSettings) => void;
  applyCeiling: (height: number) => void;
  applyContainer: (container: 'mp4' | 'mkv') => void;
}

export const DEFAULT_CEILING = 1080;
export const DEFAULT_CONTAINER: 'mp4' | 'mkv' = 'mp4';

export const CEILING_OPTIONS = [2160, 1440, 1080, 720, 480, 360] as const;

export const CONTAINER_OPTIONS: readonly { value: 'mp4' | 'mkv'; label: string }[] = [
  { value: 'mp4', label: 'MP4' },
  { value: 'mkv', label: 'MKV' },
];

const HEIGHT_TO_QUALITY: Record<number, QualityCeiling> = {
  360: '360',
  480: '480',
  720: '720',
  1080: '1080',
  1440: '1440',
  2160: '2160',
};

export function qualityFromCeiling(height: number): QualityCeiling {
  return HEIGHT_TO_QUALITY[height] ?? '1080';
}

export function containerPreference(container: 'mp4' | 'mkv'): ContainerFormat {
  return container;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  ceiling: DEFAULT_CEILING,
  container: DEFAULT_CONTAINER,
  wifiOnly: false,
  maxConcurrentDownloads: 1,
  hydrated: false,

  applySettings: (settings) =>
    set({
      ceiling: Number(settings.videoQuality) || DEFAULT_CEILING,
      container: settings.containerFormat === 'mkv' ? 'mkv' : 'mp4',
      wifiOnly: settings.wifiOnly,
      maxConcurrentDownloads: settings.maxConcurrentDownloads,
      hydrated: true,
    }),
  applyCeiling: (height) => set({ ceiling: height }),
  applyContainer: (container) => set({ container }),
}));
