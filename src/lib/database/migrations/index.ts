import {
  APP_SETTINGS_TABLE,
  DOWNLOAD_JOBS_INDEXES,
  DOWNLOAD_JOBS_TABLE,
} from '@/lib/database/schema';

/**
 * Ordered, immutable migrations. `user_version = 0` means a fresh install and
 * every migration runs; otherwise only versions above the stored number run.
 *
 * docs/DATABASE_SCHEMA.md §4. Never edit a shipped entry — add a new one.
 */

export interface Migration {
  version: number;
  name: string;
  statements: readonly string[];
  /** Documented reverse operation, for operators and tests — not run automatically. */
  rollbackNote: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    statements: [
      DOWNLOAD_JOBS_TABLE,
      ...DOWNLOAD_JOBS_INDEXES,
      APP_SETTINGS_TABLE,
      `INSERT INTO app_settings (id, created_at, updated_at)
         VALUES (1, CAST(strftime('%s','now') AS INTEGER) * 1000,
                    CAST(strftime('%s','now') AS INTEGER) * 1000)`,
    ],
    rollbackNote: 'DROP TABLE download_jobs; DROP TABLE app_settings;',
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce(
  (highest, migration) => Math.max(highest, migration.version),
  0,
);
