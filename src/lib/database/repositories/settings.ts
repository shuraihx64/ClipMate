import { getDatabase } from '@/lib/database';
import { mapSettingsRow, type AppSettingsRow } from '@/lib/database/mappers';
import type { AppSettings } from '@/types/download';

/**
 * `app_settings` repository â€” the durable owner of every preference
 * (docs/ARCHITECTURE.md Â§5). The Zustand store is only a mirror.
 */

export type SettingsPatch = Partial<AppSettings>;

const COLUMNS: Record<keyof AppSettings, string> = {
  theme: 'theme',
  videoQuality: 'video_quality',
  audioQuality: 'audio_quality',
  audioFormat: 'audio_format',
  containerFormat: 'container_format',
  downloadSubtitles: 'download_subtitles',
  includeChapters: 'include_chapters',
  embedMetadata: 'embed_metadata',
  embedThumbnail: 'embed_thumbnail',
  wifiOnly: 'wifi_only',
  maxConcurrentDownloads: 'max_concurrent_downloads',
  downloadLocation: 'download_location',
};

export async function readSettings(): Promise<AppSettings> {
  const db = getDatabase();
  const row = await db.getFirstAsync<AppSettingsRow>('SELECT * FROM app_settings WHERE id = 1');
  if (!row) {
    throw new Error('app_settings row is missing; the database was not initialised correctly.');
  }
  return mapSettingsRow(row);
}

export async function updateSettings(
  patch: SettingsPatch,
  updatedAt: number,
): Promise<AppSettings> {
  const entries = (Object.entries(patch) as [keyof AppSettings, AppSettings[keyof AppSettings]][]).filter(
    ([, value]) => value !== undefined,
  );

  if (entries.length > 0) {
    const assignments = entries.map(([key]) => `${COLUMNS[key]} = ?`);
    const values = entries.map(([key, value]) =>
      key === 'downloadSubtitles' ||
      key === 'includeChapters' ||
      key === 'embedMetadata' ||
      key === 'embedThumbnail' ||
      key === 'wifiOnly'
        ? value
          ? 1
          : 0
        : (value as string | number),
    );

    const db = getDatabase();
    await db.runAsync(
      `UPDATE app_settings SET ${assignments.join(', ')}, updated_at = ? WHERE id = 1`,
      ...values,
      updatedAt,
    );
  }

  return readSettings();
}



