import { useState } from 'react';

import { persistSettings } from '@/features/settings/settings-service';
import type { ThemeMode } from '@/lib/theme/tokens';
import {
  qualityFromCeiling,
  useSettingsStore,
} from '@/stores/settings-store';
import { useThemeStore } from '@/stores/theme-store';

/**
 * The only way a screen changes a setting: optimistic in the mirror, persisted
 * immediately, reverted with a visible message if the write fails
 * (RULES.md §6.7).
 */

export interface SettingsActions {
  setCeiling: (height: number) => Promise<void>;
  setContainer: (container: 'mp4' | 'mkv') => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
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

    setTheme: (mode: ThemeMode) => {
      const store = useThemeStore.getState();
      const previous = store.mode;
      return withRevert(
        () => store.applyMode(mode),
        () => useThemeStore.getState().applyMode(previous),
        () => persistSettings({ theme: mode }),
      );
    },
  };
}
