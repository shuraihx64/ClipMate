# Architecture

**Status:** design agreed in Phase 1; the TypeScript layers and the native module are implemented,
but the engine has not been compiled or proven on a device. Unproven behaviour is marked as such
rather than described as working.

---

## 1. Shape of the system

ClipMate is a local-first Android app in four layers. Dependencies point inward only.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Presentation      src/app/**  src/components/**                      │
│                   routes, screens, design-system primitives          │
├──────────────────────────────────────────────────────────────────────┤
│ Application       src/features/**  src/stores/**  src/hooks/**       │
│                   use cases, download manager, settings, formatting   │
├──────────────────────────────────────────────────────────────────────┤
│ Data              src/lib/database/**  src/lib/validation/**         │
│                   repositories, migrations, schemas                  │
├──────────────────────────────────────────────────────────────────────┤
│ Native            modules/clipmate-downloader (Kotlin + Chaquopy)     │
│                   yt-dlp, FFmpeg, MediaStore, background worker      │
└──────────────────────────────────────────────────────────────────────┘
```

**Allowed imports:** `app → components/features/stores/lib`, `components → features/lib`,
`features → lib/stores/types`, `lib → types`, `stores → lib/types`. Reverse imports are defects
(`RULES.md` §4).

## 2. Why this split

- The riskiest code (Python runtime, extraction, FFmpeg, MediaStore, background execution) is
  invisible to the UI. If Chaquopy forced a change, only `modules/` and
  `src/features/downloader/native/**` would move.
- Screens stay readable and testable; 90% of the UI can be developed and reviewed against typed
  feature services even before the engine is finished — with the explicit exception that a shipped
  build may never fake a download.
- SQLite is the single durable truth. Zustand holds display state derived from it, so a process
  death loses nothing but animation frames.

## 3. Native boundary contract

The Expo module exposes a small, fixed API. No Python objects, no eval, no arbitrary commands.

```ts
// src/features/downloader/native/port.ts
export interface DownloaderPort {
  probe(): Promise<EngineInfo>;
  extract(url: string): Promise<ExtractedVideo>;
  start(request: StartRequest): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
  getJob(jobId: string): Promise<NativeJobSnapshot | null>;
  deleteVideo(fileUri: string): Promise<boolean>;
  subscribe(listener: (event: PortEvent) => void): () => void;
}
```

Rules:

- Every payload is parsed by a Zod schema before it enters app state. A schema mismatch is an error,
  never a silent field drop.
- Events are `{ jobId, status, downloadedBytes, totalBytes, speedBytesPerSecond, etaSeconds }` with
  nullable numerics, plus a single terminal `onFinished` payload.
- Failures are `{ code, message, retryable }`. Codes are the same string literals in
  `src/types/download.ts`, Python's `errors.py` and Kotlin's error map.
- Native work runs on a Kotlin worker pool. JS never blocks on a download call.

Detail: `docs/ANDROID_INTEGRATION.md` and `docs/DOWNLOAD_ENGINE.md`.

## 4. Download lifecycle

```text
tap Download
   │ validate (Zod) ─── invalid ──────────────► inline error, no job created
   │ duplicate check (active job or completed URL)
   ▼
INSERT download_jobs (QUEUED)
   ▼
EXTRACTING ── metadata + formats ─► format-selector (ceiling, container, ffmpeg)
   ▼                                   └─ none → FAILED(NO_FORMAT_BELOW_CEILING)
DOWNLOADING ── events ─► throttled store update (≤4 Hz) + DB write (≤1 Hz)
   ▼
MERGING (only when split streams) ─► FFmpeg -c copy
   ▼
FINALIZING ─► publish via MediaStore ─► verify size/readable
   ▼
COMPLETED (file_uri, actual_resolution, file_size persisted)
```

Transitions are written to the database as they happen, not only at the end (`RULES.md` §7.9).
`CANCELLED` and `FAILED` perform temp-file cleanup before the row is finalised.

## 5. Ownership of facts

| Fact | Owner | Mirror |
|---|---|---|
| Settings values | `app_settings` (SQLite) | `useSettingsStore`, hydrated at boot |
| Job history and terminal state | `download_jobs` (SQLite) | list queries, invalidated on change |
| Live progress | Native worker | `useDownloadStore`, throttled; never used as durable truth |
| Media bytes | Filesystem / MediaStore | `download_jobs.file_uri` |
| Theme preference | SQLite, applied pre-paint | `useSettingsStore` |
| Ephemeral UI (filters, sheets, toasts) | Zustand only | — |

Conflict rule: SQLite wins. A store value that disagrees with the database is stale and must be
rejected, not merged.

## 6. Background execution (planned, Phase 7)

The decision is recorded as ADR-006 and must be validated on hardware before it is described as
final:

- **Android 14+** — user-initiated data transfer job (JobScheduler) for user-triggered downloads,
  which matches the platform's intent for this exact case.
- **Android 13 and below** — foreground service with the appropriate type plus WorkManager where
  the job must survive Doze.
- **Android 15+** — account for `dataSync` foreground-service time limits; downloads that exceed the
  window hand off to the job scheduler instead of looping.
- **Android 16+** — account for job-scheduling quotas on long WorkManager work.

UI never depends on a JS timer to stay alive. Progress is a native event; the notification is posted
by the native side so it keeps updating when the activity is gone.

## 7. Recovery on start

Boot order, as implemented in `src/hooks/use-app-bootstrap.ts`:

1. Open SQLite, run migrations, enable WAL and foreign keys.
2. Read the single settings row and hydrate the settings/theme mirrors.
3. Read every non-terminal job (`queued`…`finalizing`).
4. Ask the native module which jobs it still owns (`getJob`).
5. Two outcomes are implemented:
   - worker still owns the job → adopt its status and its events;
   - no worker (process died, app updated) → `paused` + `INTERRUPTED`, with a Resume action.
6. Only then render the app. A stale percentage is never shown as an active download.

Paused and interrupted jobs keep their temp directory, so Resume continues from the `.part` files
that yt-dlp left behind. Completed jobs and explicit cancellations delete their temp directory; the
native engine also prunes directories untouched for seven days. A `COMPLETED` row whose URI no
longer resolves surfaces through the Saved screen's play/delete actions rather than a silent
failure.

## 8. Error model

One union owns the vocabulary; one module owns the copy.

```ts
type DownloadErrorCode =
  | 'UNSUPPORTED_URL' | 'INVALID_URL' | 'DUPLICATE_JOB'
  | 'EXTRACT_FAILED' | 'VIDEO_UNAVAILABLE' | 'LOGIN_REQUIRED'
  | 'NO_FORMAT_BELOW_CEILING' | 'NO_AUDIO_STREAM'
  | 'NETWORK_UNAVAILABLE' | 'RATE_LIMITED' | 'DISK_FULL'
  | 'MERGE_FAILED' | 'CANCELLED' | 'INTERRUPTED'
  | 'PERMISSION_DENIED' | 'PUBLISH_FAILED' | 'UNKNOWN';
```

Mapping lives in `src/features/downloader/errors.ts`. Unknown upstream text is logged (dev builds,
redacted) and shown as `UNKNOWN` with a retry affordance — never displayed raw.

## 9. Testing seams

- `platform-detector`, `format-selector`, `errors`, URL schemas: pure functions, fully unit-tested.
- `download-manager`: injected native port, so lifecycle rules are testable with a fake port.
- Repositories: exercised against a real in-memory/temporary SQLite database, not a mock of SQL.
- The real engine has its own instrumented tests and a manual device checklist
  (`docs/TESTING.md`).

## 10. Open architectural questions

| Question | Resolved in |
|---|---|
| Does Chaquopy + yt-dlp + FFmpeg actually run on ARM64 with acceptable size and time-to-first-progress? | Phase 2 POC → ADR-001/002 |
| Which maintained FFmpegKit fork, and which package variant (`min`/`video`/`https`)? | Phase 2 → ADR-002 |
| ABI set: `arm64-v8a` only, or also `armeabi-v7a`? (roughly doubles native payload) | Phase 2 measurement → ADR-007 |
| Pause/resume: supported for the formats we actually meet? | Phase 6; UI only ships what works |
| Final background strategy per Android version | Phase 7 → ADR-006 |
