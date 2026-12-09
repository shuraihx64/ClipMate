import {
  readSettings,
  updateSettings,
  type SettingsPatch,
} from '@/lib/database/repositories/settings';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeStore } from '@/stores/theme-store';
import type { AppSettings } from '@/types/download';

/**
 * Settings use cases. The database is the owner; the stores are mirrors
 * (RULES.md §6.2). Nothing here invents a value: a failed write is rethrown so
 * the caller can revert its optimistic change and tell the user.
 */

export async function loadSettings(): Promise<AppSettings> {
  return readSettings();
}

/** Applies a hydrated row to both mirrors. Called once, before first paint. */
export function applySettingsToStores(settings: AppSettings): void {
  useSettingsStore.getState().applySettings(settings);
  useThemeStore.getState().applyMode(settings.theme);
}

export async function persistSettings(
  patch: SettingsPatch,
  now: number = Date.now(),
): Promise<AppSettings> {
  return updateSettings(patch, now);
}
