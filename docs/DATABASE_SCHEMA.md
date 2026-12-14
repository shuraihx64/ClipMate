# Database Schema

**Status:** design fixed in Phase 1, implemented in Phase 5. Tables below are the target; migrate
with `PRAGMA user_version` and never edit a shipped migration.

Engine: **expo-sqlite** (SQLite 3.x on device). WAL enabled. Foreign keys on. All timestamps are
**UTC epoch milliseconds** stored as `INTEGER`.

---

## 1. Files and location

```text
databases/clipmate.db        SQLite database (app-private)
databases/clipmate.db-wal    write-ahead log
databases/clipmate.db-shm    shared memory
```

Opened once at boot with:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
```

No media bytes are ever stored here — only URIs, paths and metadata (`RULES.md` §7.6).

## 2. `download_jobs`

One row per download attempt. A completed row **is** a Saved item; there is no second table to keep
in sync.

```sql
CREATE TABLE download_jobs (
  id                  TEXT PRIMARY KEY,                -- uuid v4
  source_url          TEXT NOT NULL,                   -- url exactly as supplied
  canonical_url       TEXT NOT NULL,                   -- normalised, used for dedupe
  platform            TEXT NOT NULL
                      CHECK (platform IN ('facebook','tiktok')),
  video_id            TEXT,                            -- extractor id when known

  title               TEXT,
  thumbnail_url       TEXT,
  duration_seconds    INTEGER,
  uploader            TEXT,

  target_quality      TEXT NOT NULL
                      CHECK (target_quality IN ('best','2160','1440','1080','720','480','360')),
  container_format    TEXT NOT NULL
                      CHECK (container_format IN ('mp4','mkv','auto')),
  actual_resolution   TEXT,                            -- e.g. '1080x1920'
  actual_codec        TEXT,                            -- e.g. 'avc1+mp4a'

  file_size           INTEGER,                         -- final bytes, null until published
  temporary_path      TEXT,                            -- app-private working path
  file_uri            TEXT,                            -- content:// after MediaStore publish
  display_name        TEXT,                            -- name MediaStore actually assigned
  file_extension      TEXT,

  status              TEXT NOT NULL
                      CHECK (status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING',
                                        'FINALIZING','COMPLETED','FAILED','CANCELLED','PAUSED')),
  progress            INTEGER NOT NULL DEFAULT 0       -- 0..100 persisted (throttled)
                      CHECK (progress BETWEEN 0 AND 100),
  downloaded_bytes    INTEGER NOT NULL DEFAULT 0,

  error_code          TEXT,
  error_message       TEXT,                            -- user-facing, already mapped

  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  completed_at        INTEGER,

  CHECK (status != 'COMPLETED' OR (file_uri IS NOT NULL AND file_size > 0))
);

-- One active job per canonical URL: prevents double-submit races at the storage layer.
CREATE UNIQUE INDEX ux_jobs_active_canonical
  ON download_jobs (canonical_url)
  WHERE status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING','FINALIZING','PAUSED');

-- Library queries
CREATE INDEX ix_jobs_saved       ON download_jobs (completed_at DESC)      WHERE status = 'COMPLETED';
CREATE INDEX ix_jobs_active      ON download_jobs (created_at)             WHERE status NOT IN ('COMPLETED','FAILED','CANCELLED');
CREATE INDEX ix_jobs_platform    ON download_jobs (platform, completed_at DESC);
CREATE INDEX ix_jobs_canonical   ON download_jobs (canonical_url);
CREATE INDEX ix_jobs_title       ON download_jobs (title COLLATE NOCASE);
```

Field notes:

- `source_url` is kept so "Copy original link" works even after redirects. It is never sent
  anywhere except back through yt-dlp on an explicit Retry.
- `canonical_url` is what dedupe uses; it strips tracking parameters but preserves the platform id.
- `target_quality` is captured at creation, so a later Settings change does not rewrite history. The
  ceiling applied to a job is the one in force when it started.
- `error_message` is stored already-mapped user copy; raw upstream text stays in logs only. Retry
  re-runs extraction rather than replaying stored formats.
- `file_size` is read back from MediaStore after publication, not trusted from yt-dlp's estimate.
- The `CHECK` on `COMPLETED` is the last line of defence against registering a phantom video.

## 3. `app_settings`

Single row, `id = 1`. Written on every change; the store mirrors it.

```sql
CREATE TABLE app_settings (
  id                       INTEGER PRIMARY KEY CHECK (id = 1),
  theme                    TEXT NOT NULL DEFAULT 'system'
                           CHECK (theme IN ('light','dark','amoled','system')),
  video_quality            TEXT NOT NULL DEFAULT 'best'
                           CHECK (video_quality IN ('best','2160','1440','1080','720','480','360')),
  container_format         TEXT NOT NULL DEFAULT 'auto'
                           CHECK (container_format IN ('mp4','mkv','auto')),
  download_subtitles       INTEGER NOT NULL DEFAULT 0 CHECK (download_subtitles IN (0,1)),
  embed_metadata           INTEGER NOT NULL DEFAULT 1 CHECK (embed_metadata IN (0,1)),
  embed_thumbnail          INTEGER NOT NULL DEFAULT 0 CHECK (embed_thumbnail IN (0,1)),
  wifi_only                INTEGER NOT NULL DEFAULT 0 CHECK (wifi_only IN (0,1)),
  max_concurrent_downloads INTEGER NOT NULL DEFAULT 1
                           CHECK (max_concurrent_downloads IN (1,2,3)),
  download_location        TEXT NOT NULL DEFAULT 'Movies/ClipMate',
  created_at               INTEGER NOT NULL,
  updated_at               INTEGER NOT NULL
);

INSERT OR IGNORE INTO app_settings (id, created_at, updated_at)
VALUES (1, unixepoch('subsec') * 1000, unixepoch('subsec') * 1000);
```

`download_location` is stored as the MediaStore relative path. Changing it affects **future**
downloads only; existing files keep their URI. The UI states this explicitly.

## 4. Migrations

- Version tracked with `PRAGMA user_version`. Migrations are an ordered array of
  `{ version, name, up(db) }` in `src/lib/database/migrations/`.
- Run inside a transaction per migration; on failure the transaction rolls back and the app surfaces
  a blocking "database could not be upgraded" state rather than running on a half-schema.
- `user_version = 0` means fresh install → apply every migration in order.
- Shipped migrations are immutable. Fixing a mistake means a new migration.
- Every migration ships with a test that creates the previous version's schema, applies the
  migration, and asserts the resulting columns, indexes and constraints.

Planned sequence:

| Version | Change |
|---|---|
| 1 | `download_jobs`, `app_settings`, indexes above |
| 2 | *reserved* — first real change after Phase 5 (e.g. subtitle path or playlist grouping) |

## 5. Representative queries

```sql
-- Saved library, newest first, paged
SELECT * FROM download_jobs
WHERE status = 'COMPLETED'
ORDER BY completed_at DESC
LIMIT ? OFFSET ?;

-- Saved library, search + platform filter
SELECT * FROM download_jobs
WHERE status = 'COMPLETED'
  AND (?1 IS NULL OR platform = ?1)
  AND (?2 IS NULL OR title LIKE '%' || ?2 || '%' COLLATE NOCASE)
ORDER BY completed_at DESC;

-- Active work for Home
SELECT * FROM download_jobs
WHERE status NOT IN ('COMPLETED','FAILED','CANCELLED')
ORDER BY created_at ASC;

-- Duplicate guard before insert
SELECT id, status FROM download_jobs
WHERE canonical_url = ? AND status IN ('QUEUED','EXTRACTING','DOWNLOADING','MERGING','FINALIZING','PAUSED')
LIMIT 1;

-- Storage totals
SELECT COUNT(*) AS videos, COALESCE(SUM(file_size),0) AS bytes
FROM download_jobs WHERE status = 'COMPLETED';

-- Startup reconciliation candidates
SELECT * FROM download_jobs
WHERE status NOT IN ('COMPLETED','FAILED','CANCELLED');
```

All queries are parameterized; the repository layer maps `snake_case` rows to typed
`DownloadJob` objects and is the only place that does so (`RULES.md` §7.7).

## 6. Consistency with the filesystem

The database and MediaStore cannot be kept in sync by SQL alone, so three routines enforce it:

1. **Publish** — insert row → download → publish → verify → `COMPLETED`. A row never claims a file
   that was not verified (`RULES.md` §7.9).
2. **Open/refresh** — opening a saved item checks the URI still resolves; a missing file flips a
   display flag (`missing`) without deleting the row, so the user decides.
3. **Cleanup** — a maintenance pass removes temp directories with no active job, and failed/
   cancelled rows older than N days if the user chose automatic cleanup (default: keep, user clears
   manually).

Two distinct destructive operations, never merged into one action:

| Action | Row | File |
|---|---|---|
| Remove from history | deleted | untouched |
| Delete video | deleted | deleted through MediaStore, then row deleted |
| Clear failed jobs | `FAILED`/`CANCELLED` rows deleted | temp files deleted (no published file exists) |

## 7. Retention and size

- No automatic deletion of completed videos. Storage pressure is surfaced in Settings instead.
- Failed/cancelled rows are retained until the user clears them, capped at 200 rows (oldest trimmed)
  so history cannot grow without bound.
- `progress` is persisted at ≤1 Hz to bound write amplification; WAL keeps readers unblocked.

## 8. Failure modes and handling

| Failure | Handling |
|---|---|
| Disk full mid-download | job `FAILED(DISK_FULL)`, temp removed, no row with a URI |
| Corrupted database | detected on open → offer reset (deletes DB, keeps published media, rescans not possible) with an explicit warning |
| Migration failure | blocking screen, no partial schema, support path documented |
| Duplicate insert race | partial unique index raises; repository returns the existing job |
| Process killed during write | WAL + transaction boundary means the row is either old or new, never torn |
| External deletion of a file | detected on open, marked missing, user can remove the row |
