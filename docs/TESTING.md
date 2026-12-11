# Testing

**Status:** strategy fixed in Phase 1; suites built alongside each phase. Targets below are the plan
until the corresponding code exists.

---

## 1. Principle

Tests exist to catch the failures this product actually has:

- a format ceiling silently exceeded,
- a progress bar that lies,
- a job marked complete whose file is gone,
- a download that dies when the app is backgrounded,
- a database that cannot migrate,
- a URL shape that slips through validation.

Everything else is secondary. Tests never hit the network; recorded fixtures and fakes stand in.

## 2. Layers

| Layer | Tool | What it proves |
|---|---|---|
| Pure logic | Jest (`jest-expo`) | URL parsing, canonicalisation, format selection, error mapping, formatters, job helpers, manager lifecycle with a fake port/store |
| Components | `@testing-library/react-native` | render, states, action wiring, a11y labels |
| Data | Jest + real SQLite (in-memory/temp file) | migrations, repositories, constraints, recovery |
| Native | JUnit + AndroidX Test | interpreter boot, yt-dlp import, bridge serialisation, FFmpeg session, MediaStore publish |
| End-to-end | Maestro (fallback Detox) | three tabs, download start, theme switch, saved actions |
| Manual device | checklist §7 | background survival, notification actions, release build |

## 3. Unit tests — required cases

### URL validation / platform detection
- TikTok: `tiktok.com/@user/video/123`, `vm.tiktok.com/ABC`, `vt.tiktok.com/ABC`, with query params.
- Facebook: `/watch?v=1`, `/reel/1`, `/videos/1`, `fb.watch/abc`, `/share/v/abc`.
- Rejections: `http://`, `javascript:`, `file:///`, `facebook.com.evil.tld`, credentials in URL,
  port 8080, whitespace-only, empty.
- Canonicalisation: tracking params stripped; two spellings of the same video collapse; different
  videos do not.
- Duplicate detection against active and completed jobs.

### Format selection
- Best available picks the highest usable resolution.
- Each ceiling 2160/1440/1080/720/480/360 with formats above, at, and below it.
- Combined A/V chosen when available; merge path when video-only + audio.
- Missing audio → `NO_AUDIO_STREAM`; no format under ceiling → `NO_FORMAT_BELOW_CEILING`.
- Unknown height treated as ineligible under a ceiling.
- MP4 target with incompatible codecs → MKV rather than re-encode; FFmpeg unavailable → clear error.
- Deterministic tie-breaking.

### Error mapping
- Every `DownloadErrorCode` maps to non-empty user copy.
- No copy contains a URL, stack trace, or upstream exception text.

### Formatters
- Byte sizes, durations, ETA, dates (locale-stable expectations).

### Publishing paths (native, JVM)
- Audio-only job → `MediaStore.Audio`, `audio/*` MIME, `RELATIVE_PATH` remapped from `Movies/...`
  to `Music/...`; valid audio folders (`Music/...`, `Podcasts/...`) are preserved.
- Audio-only WebM never claims `video/webm`; video mapping is unchanged.
- Saved-screen MIME is derived from the MediaStore URI so audio rows open and share as audio.

## 4. Database tests

- Fresh open applies all migrations; `user_version` equals latest.
- Applying migration N on a v(N-1) database preserves existing rows.
- Failed migration rolls back and leaves `user_version` unchanged.
- `app_settings` singleton: insert is idempotent, constraints reject invalid values.
- `download_jobs` CHECK rejects `COMPLETED` without `file_uri`/`file_size`.
- Partial unique index blocks a second active row for the same canonical URL (race simulation).
- Repository round-trips map snake_case ↔ camelCase correctly, including nulls.
- Concurrent writes do not corrupt state (two async writers, WAL on).
- Deleting a history row leaves the file; deleting a video removes both.

## 5. Native / integration tests

Instrumented, on device:
1. `probe()` returns non-empty python, yt-dlp and ffmpeg versions.
2. Extraction against a recorded fixture path (offline) parses into the expected schema.
3. Bridge serialisation: Python dict → JSON → Zod parse succeeds; malformed payload fails loudly.
4. Cancellation stops a running download and removes temp output; Pause keeps the `.part` files and
   Resume continues from the same byte offset (verified for a single file and for split A/V).
5. FFmpeg merge produces a playable file with both streams (fixture files).
6. MediaStore publish returns a URI, size matches, MIME correct, `IS_PENDING` cleared.
7. Worker restart after process death reconciles a job to `INTERRUPTED`, not `COMPLETED`.

Live-network extraction tests are **not** in CI; they are a manual device checklist item because
platforms change without notice and would make CI flaky.

## 6. UI tests

- Bottom bar: three tabs, correct labels, active state, state preserved when returning.
- Home: invalid URL shows inline error and no job; valid URL starts a job; Download is disabled only
  for empty input; Paste and Clear work; disabled during no-op states.
- Download card: each status renders its actions; cancel calls the manager; retry re-enqueues.
- Saved: empty state copy exactly as specified and "Go to Home" navigates; list renders; search,
  platform filter, three sort orders; long-press action sheet.
- Settings: quality/format/theme selection persists (re-mount reads the value back); storage stats
  update; destructive confirmations appear.
- Themes: Light, Dark, AMOLED applied to a dialog and a card, not just the background.
- Accessibility: every icon button has a label; progress exposes a value; 200% font scale does not
  clip Home, cards or Settings.
- Android back: from Saved/Settings returns to Home; sheet closes before navigating.

## 7. Manual checklist (every release)

| Area | Check |
|---|---|
| Engine | Facebook public video downloads; TikTok public video downloads |
| Quality | 360p and 1080p ceilings both honoured on real content |
| Background | lock screen mid-download → still progressing; notification updates |
| Notification | actions cancel and open the app |
| Pause/Resume | pause mid-download, wait, resume → progress continues from the paused byte count, not 0 |
| Kill | force-stop mid-download → relaunch shows interrupted, Resume continues from the partial file |
| Storage | video exists in `Movies/ClipMate/`, plays in system player, share works |
| Audio | audio-only download (m4a and webm source) saves under `Music/ClipMate/`, plays and shares as audio |
| Offline | start download with airplane mode → clear retryable error |
| Themes | all four modes across all three tabs, including dialogs and sheets |
| Scale | 200% font, small screen (≤ 5.5"), no clipping |
| Release | signed release build installs and performs the above |

## 8. Device matrix

| Dimension | Values |
|---|---|
| ABI | `arm64-v8a` (required); `armeabi-v7a` if shipped |
| Android | 13 or lower, 14, 15, 16/current target |
| Skin | at least one device with gesture nav and one with buttons |
| Build | debug and minified release |

A physical ARM64 device is mandatory — emulators cannot validate Chaquopy performance, MediaStore
behaviour under real conditions, or the release packaging of native libs.

## 9. Fixtures

- Recorded yt-dlp metadata JSON for one Facebook and one TikTok video (small, public, permitted),
  stored under `src/features/downloader/__fixtures__/`.
- Tiny synthetic media files for merge tests (a few hundred KB), not real downloads.
- No fixture may be copyrighted third-party media. No credentials.

## 10. CI

```text
install (npm ci) → lint → typecheck → jest → (native build on CI runner: assembleDebug)
```

Instrumented and E2E suites run on a self-hosted/physical device job or locally; they are required
before tagging a release. CI must never download third-party videos.

## 11. Definition of done for a change

1. Unit/component tests added or updated and green.
2. `lint`, `typecheck` clean.
3. Affected flow exercised on a device (at least debug).
4. Docs and CHANGELOG updated when behaviour is user-visible.
5. No skipped/todo tests left behind without an issue reference in the commit body.
