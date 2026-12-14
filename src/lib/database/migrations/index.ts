import { DOWNLOAD_JOBS_INDEXES } from '@/lib/database/schema';

export interface Migration {
  version: number;
  name: string;
  statements: readonly string[];
  rollbackNote: string;
}

const DOWNLOAD_JOBS_TABLE_V1 = `
CREATE TABLE download_jobs (
  id                  TEXT PRIMARY KEY,
  source_url          TEXT NOT NULL,
  canonical_url       TEXT NOT NULL,
  platform            TEXT NOT NULL
                      CHECK (platform IN ('facebook','tiktok')),
  video_id            TEXT,

  title               TEXT,
  thumbnail_url       TEXT,
  duration_seconds    INTEGER,
  uploader            TEXT,

  target_quality      TEXT NOT NULL
                      CHECK (target_quality IN ('best','2160','1440','1080','720','480','360')),
  container_format    TEXT NOT NULL
                      CHECK (container_format IN ('mp4','mkv','auto')),
  actual_resolution   TEXT,
  actual_codec        TEXT,

  file_size           INTEGER,
  temporary_path      TEXT,
  file_uri            TEXT,
  display_name        TEXT,
  file_extension      TEXT,

  status              TEXT NOT NULL
                      CHECK (status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING',
                                        'FINALIZING','COMPLETED','FAILED','CANCELLED','PAUSED')),
  progress            INTEGER NOT NULL DEFAULT 0
                      CHECK (progress BETWEEN 0 AND 100),
  downloaded_bytes    INTEGER NOT NULL DEFAULT 0,

  error_code          TEXT,
  error_message       TEXT,

  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  completed_at        INTEGER,

  CHECK (status != 'COMPLETED' OR (file_uri IS NOT NULL AND file_size > 0))
)`.trim();

const APP_SETTINGS_TABLE_V1 = `
CREATE TABLE app_settings (
  id                       INTEGER PRIMARY KEY CHECK (id = 1),
  theme                    TEXT NOT NULL DEFAULT 'system'
                           CHECK (theme IN ('light','dark','amoled','system')),
  video_quality            TEXT NOT NULL DEFAULT '720'
                           CHECK (video_quality IN ('best','2160','1440','1080','720','480','360')),
  container_format         TEXT NOT NULL DEFAULT 'mp4'
                           CHECK (container_format IN ('mp4','mkv','auto')),
  download_subtitles       INTEGER NOT NULL DEFAULT 1 CHECK (download_subtitles IN (0,1)),
  embed_metadata           INTEGER NOT NULL DEFAULT 1 CHECK (embed_metadata IN (0,1)),
  embed_thumbnail          INTEGER NOT NULL DEFAULT 1 CHECK (embed_thumbnail IN (0,1)),
  wifi_only                INTEGER NOT NULL DEFAULT 0 CHECK (wifi_only IN (0,1)),
  max_concurrent_downloads INTEGER NOT NULL DEFAULT 1
                           CHECK (max_concurrent_downloads IN (1,2,3)),
  download_location        TEXT NOT NULL DEFAULT 'Downloads/ClipMate',
  created_at               INTEGER NOT NULL,
  updated_at               INTEGER NOT NULL
)`.trim();

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    statements: [
      DOWNLOAD_JOBS_TABLE_V1,
      ...DOWNLOAD_JOBS_INDEXES,
      APP_SETTINGS_TABLE_V1,
      `INSERT INTO app_settings (id, created_at, updated_at)
         VALUES (1, CAST(strftime('%s','now') AS INTEGER) * 1000,
                    CAST(strftime('%s','now') AS INTEGER) * 1000)`,
    ],
    rollbackNote: 'DROP TABLE download_jobs; DROP TABLE app_settings;',
  },
  {
    version: 2,
    name: 'add_audio_quality_setting',
    statements: [
      `ALTER TABLE app_settings ADD COLUMN audio_quality TEXT NOT NULL DEFAULT '128'
         CHECK (audio_quality IN ('best','320','192','128','64'))`,
    ],
    rollbackNote: 'Recreate app_settings without audio_quality and copy data back.',
  },
  {
    version: 3,
    name: 'add_audio_format_setting',
    statements: [
      `ALTER TABLE app_settings ADD COLUMN audio_format TEXT NOT NULL DEFAULT 'mp3'
         CHECK (audio_format IN ('m4a','mp3','opus'))`,
    ],
    rollbackNote: 'Recreate app_settings without audio_format and copy data back.',
  },
  {
    version: 4,
    name: 'add_include_chapters_setting',
    statements: [
      `ALTER TABLE app_settings ADD COLUMN include_chapters INTEGER NOT NULL DEFAULT 1
         CHECK (include_chapters IN (0,1))`,
    ],
    rollbackNote: 'Recreate app_settings without include_chapters and copy data back.',
  },
  {
    version: 5,
    name: 'allow_any_platform',
    statements: [
      `CREATE TABLE download_jobs_new (
  id                  TEXT PRIMARY KEY,
  source_url          TEXT NOT NULL,
  canonical_url       TEXT NOT NULL,
  platform            TEXT NOT NULL,
  video_id            TEXT,
  title               TEXT,
  thumbnail_url       TEXT,
  duration_seconds    INTEGER,
  uploader            TEXT,
  target_quality      TEXT NOT NULL
                      CHECK (target_quality IN ('best','2160','1440','1080','720','480','360')),
  container_format    TEXT NOT NULL
                      CHECK (container_format IN ('mp4','mkv','auto')),
  actual_resolution   TEXT,
  actual_codec        TEXT,
  file_size           INTEGER,
  temporary_path      TEXT,
  file_uri            TEXT,
  display_name        TEXT,
  file_extension      TEXT,
  status              TEXT NOT NULL
                      CHECK (status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING',
                                        'FINALIZING','COMPLETED','FAILED','CANCELLED','PAUSED')),
  progress            INTEGER NOT NULL DEFAULT 0
                      CHECK (progress BETWEEN 0 AND 100),
  downloaded_bytes    INTEGER NOT NULL DEFAULT 0,
  error_code          TEXT,
  error_message       TEXT,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  completed_at        INTEGER,
  CHECK (status != 'COMPLETED' OR (file_uri IS NOT NULL AND file_size > 0))
)`,
      'INSERT INTO download_jobs_new SELECT * FROM download_jobs',
      'DROP TABLE download_jobs',
      'ALTER TABLE download_jobs_new RENAME TO download_jobs',
      `CREATE UNIQUE INDEX ux_jobs_active_canonical
     ON download_jobs (canonical_url)
     WHERE status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING','FINALIZING','PAUSED')`,
      `CREATE INDEX ix_jobs_saved    ON download_jobs (completed_at DESC) WHERE status = 'COMPLETED'`,
      `CREATE INDEX ix_jobs_active   ON download_jobs (created_at)
     WHERE status NOT IN ('COMPLETED','FAILED','CANCELLED')`,
      `CREATE INDEX ix_jobs_platform ON download_jobs (platform, completed_at DESC)`,
      `CREATE INDEX ix_jobs_canonical ON download_jobs (canonical_url)`,
      `CREATE INDEX ix_jobs_title    ON download_jobs (title COLLATE NOCASE)`,
    ],
    rollbackNote: 'Recreate download_jobs with platform CHECK (facebook,tiktok) and copy data back.',
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce(
  (highest, migration) => Math.max(highest, migration.version),
  0,
);
