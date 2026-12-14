# ClipMate architecture — condensed reference

Full detail: `docs/ARCHITECTURE.md`. This file is the short version an agent needs mid-task.

## Layers and import direction

```text
src/app            → may import components, features, stores, lib
src/components     → may import features, lib (ui/** may import neither)
src/features       → may import lib, stores, types
src/lib            → may import types only
modules/…          → native, reached only through src/features/downloader/native/**
```

Reverse imports and `lib → components` are defects. No circular imports.

## Native contract

```ts
probe(): Promise<{ pythonVersion; ytdlpVersion; ffmpegVersion | null }>
extract(url): Promise<{ metadata: VideoMetadata; formats: FormatSummary[] }>
start(request: StartRequest): Promise<{ jobId: string }>
cancel(jobId): Promise<void>
getJob(jobId): Promise<NativeJobState | null>
subscribe(listener): () => void
```

- Named operations only. No eval, no arbitrary commands, no JS-supplied filesystem paths.
- Every payload parsed by Zod on arrival; shape mismatch is an error, not a coercion.
- Errors: `{ code: DownloadErrorCode; message: string; retryable: boolean }`.
- Numeric progress fields may be `null` (unknown total/speed/eta) — null must reach the UI as null.

## State machine

```text
QUEUED → EXTRACTING → DOWNLOADING → MERGING? → FINALIZING → COMPLETED
   └──────────────► FAILED | CANCELLED | PAUSED(only if resume is real)
```

- Every transition is persisted as it happens.
- `COMPLETED` requires a published URI plus verified size > 0 (DB CHECK enforces it too).
- Cancel cleans temp files before the row is finalised.

## Ownership

| Fact | Owner |
|---|---|
| Settings | `app_settings` |
| Job history / terminal state | `download_jobs` |
| Live progress | native → `useDownloadStore` (throttled ≤4 Hz UI, ≤1 Hz DB) |
| Media bytes | MediaStore / filesystem |

## Startup reconciliation

1. Migrate, enable WAL + foreign keys.
2. Load non-terminal jobs.
3. Ask native `getJob` for each.
4. Adopt live worker / resume / mark `FAILED(INTERRUPTED)`.
5. Sweep orphan temp dirs, flag completed rows whose file is missing.
6. Only then render Home — a stale percentage is never shown as active.

## Error vocabulary

`UNSUPPORTED_URL`, `INVALID_URL`, `DUPLICATE_JOB`, `EXTRACT_FAILED`, `VIDEO_UNAVAILABLE`,
`LOGIN_REQUIRED`, `NO_FORMAT_BELOW_CEILING`, `NO_AUDIO_STREAM`, `NETWORK_UNAVAILABLE`,
`RATE_LIMITED`, `DISK_FULL`, `MERGE_FAILED`, `CANCELLED`, `INTERRUPTED`, `PERMISSION_DENIED`,
`PUBLISH_FAILED`, `UNKNOWN`.

Copy lives in `src/features/downloader/errors.ts`. Never surface raw upstream text, URLs or traces.
