import { useState } from 'react';

import { persistSettings } from '@/features/settings/settings-service';
import {
  clearCompletedHistory,
  clearUnfinished,
} from '@/lib/database/repositories/download-jobs';
import type { ThemeMode } from '@/lib/theme/tokens';
import { useDownloadStore } from '@/stores/download-store';
import {
  qualityFromCeiling,
  useSettingsStore,
} from '@/stores/settings-store';
import { useThemeStore } from '@/stores/theme-store';

/**
 * The only way a screen changes a setting: optimistic in the mirror, persisted
 * immediately, reverted with a visible message if the write fails
 * (RULES.md Â§6.7).
 */

export interface SettingsActions {
  setCeiling: (height: number) => Promise<void>;
  setContainer: (container: 'mp4' | 'mkv') => Promise<void>;
  setWifiOnly: (enabled: boolean) => Promise<void>;
  setDownloadSubtitles: (enabled: boolean) => Promise<void>;
  setIncludeChapters: (enabled: boolean) => Promise<void>;
  setEmbedMetadata: (enabled: boolean) => Promise<void>;
  setEmbedThumbnail: (enabled: boolean) => Promise<void>;
  setMaxConcurrentDownloads: (count: 1 | 2 | 3) => Promise<void>;
  setAudioQuality: (value: 'best' | '320' | '192' | '128' | '64') => Promise<void>;
  setAudioFormat: (value: 'm4a' | 'mp3' | 'opus') => Promise<void>;
  setDownloadLocation: (location: string) => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
  clearFailedJobs: () => Promise<void>;
  clearSavedHistory: () => Promise<void>;
  /** Last persistence failure, already safe to display. */
  error: string | null;
  clearError: () => void;
}

export function useSettingsActions(): SettingsActions {
  const [error, setError] = useState<string | null>(null);

  async function withRevert(
    apply: () => void,
    revert: () => void,
    write: () => Promise<unknown>,
  ): Promise<void> {
    apply();
    try {
      await write();
      setError(null);
    } catch {
      revert();
      setError('Could not save that preference. Try again.');
    }
  }

  return {
    error,
    clearError: () => setError(null),

    setCeiling: (height: number) => {
      const store = useSettingsStore.getState();
      const previous = store.ceiling;
      return withRevert(
        () => store.applyCeiling(height),
        () => useSettingsStore.getState().applyCeiling(previous),
        () => persistSettings({ videoQuality: qualityFromCeiling(height) }),
      );
    },

    setContainer: (container: 'mp4' | 'mkv') => {
      const store = useSettingsStore.getState();
      const previous = store.container;
      return withRevert(
        () => store.applyContainer(container),
        () => useSettingsStore.getState().applyContainer(previous),
        () => persistSettings({ containerFormat: container }),
      );
    },

    setWifiOnly: (enabled: boolean) => {
      const store = useSettingsStore.getState();
      const previous = store.wifiOnly;
      return withRevert(
        () => store.applyWifiOnly(enabled),
        () => useSettingsStore.getState().applyWifiOnly(previous),
        () => persistSettings({ wifiOnly: enabled }),
      );
    },

    setDownloadSubtitles: (enabled: boolean) => {
      const store = useSettingsStore.getState();
      const previous = store.downloadSubtitles;
      return withRevert(
        () => store.applyDownloadSubtitles(enabled),
        () => useSettingsStore.getState().applyDownloadSubtitles(previous),
        () => persistSettings({ downloadSubtitles: enabled }),
      );
    },

    setIncludeChapters: (enabled: boolean) => {
      const store = useSettingsStore.getState();
      const previous = store.includeChapters;
      return withRevert(
        () => store.applyIncludeChapters(enabled),
        () => useSettingsStore.getState().applyIncludeChapters(previous),
        () => persistSettings({ includeChapters: enabled } as any),
      );
    },

    setEmbedMetadata: (enabled: boolean) => {
      const store = useSettingsStore.getState();
      const previous = store.embedMetadata;
      return withRevert(
        () => store.applyEmbedMetadata(enabled),
        () => useSettingsStore.getState().applyEmbedMetadata(previous),
        () => persistSettings({ embedMetadata: enabled }),
      );
    },

    setEmbedThumbnail: (enabled: boolean) => {
      const store = useSettingsStore.getState();
      const previous = store.embedThumbnail;
      return withRevert(
        () => store.applyEmbedThumbnail(enabled),
        () => useSettingsStore.getState().applyEmbedThumbnail(previous),
        () => persistSettings({ embedThumbnail: enabled }),
      );
    },

    setMaxConcurrentDownloads: (count: 1 | 2 | 3) => {
      const store = useSettingsStore.getState();
      const previous = store.maxConcurrentDownloads;
      return withRevert(
        () => store.applyMaxConcurrentDownloads(count),
        () => useSettingsStore.getState().applyMaxConcurrentDownloads(previous),
        () => persistSettings({ maxConcurrentDownloads: count }),
      );
    },

    setAudioQuality: (value: 'best' | '320' | '192' | '128' | '64') => {
      const store = useSettingsStore.getState();
      const previous = store.audioQuality;
      return withRevert(
        () => store.applyAudioQuality(value),
        () => useSettingsStore.getState().applyAudioQuality(previous),
        () => persistSettings({ audioQuality: value } as any),
      );
    },

    setAudioFormat: (value: 'm4a' | 'mp3' | 'opus') => {
      const store = useSettingsStore.getState();
      const previous = store.audioFormat;
      return withRevert(
        () => store.applyAudioFormat(value),
        () => useSettingsStore.getState().applyAudioFormat(previous),
        () => persistSettings({ audioFormat: value } as any),
      );
    },

    setDownloadLocation: (location: string) => {
      const store = useSettingsStore.getState();
      const previous = store.downloadLocation;
      const next = location.trim() || 'Downloads/ClipMate';
      return withRevert(
        () => store.applyDownloadLocation(next),
        () => useSettingsStore.getState().applyDownloadLocation(previous),
        () => persistSettings({ downloadLocation: next } as any),
      );
    },

    setTheme: (mode: ThemeMode) => {
      const store = useThemeStore.getState();
      const previous = store.mode;
      return withRevert(
        () => store.applyMode(mode),
        () => useThemeStore.getState().applyMode(previous),
        () => persistSettings({ theme: mode }),
      );
    },

    clearFailedJobs: async () => {
      try {
        await clearUnfinished();
        useDownloadStore.getState().bumpRevision();
        setError(null);
      } catch {
        setError('Could not clear failed jobs.');
      }
    },

    clearSavedHistory: async () => {
      try {
        await clearCompletedHistory();
        useDownloadStore.getState().bumpRevision();
        setError(null);
      } catch {
        setError('Could not clear saved history.');
      }
    },
  };
}




