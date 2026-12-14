# Android Integration

**Status:** the native module, Python bridge, FFmpeg remux and MediaStore publication exist as code,
but **nothing here has been compiled or run on a device yet** (see §9). Treat every claim below as an
implementation to verify, not evidence.

---

## 1. What runs natively, and why

| Concern | Where | Reason |
|---|---|---|
| Python runtime | Chaquopy in `modules/clipmate-downloader` | yt-dlp is Python; no supported standalone aarch64 binary |
| Extraction / download | yt-dlp inside the embedded interpreter | official extractors, format metadata, progress hooks |
| Audio+video merge | FFmpegKit fork (LGPL) in the same module | remux without re-encoding |
| Publication to shared storage | MediaStore (Kotlin) | scoped storage, no broad permission |
| Bridge to JS | Expo Modules API (Kotlin) | typed functions and events |
| Background survival | JobScheduler / foreground service | JS timers do not survive backgrounding — **not implemented yet** |

Everything else — screens, state, database, settings — stays in TypeScript.

## 2. Toolchain requirements

| Requirement | Value | Note |
|---|---|---|
| JDK | 17 or 21 | JDK 26 present on the dev machine is **not** supported by AGP/Gradle |
| AGP | inside Chaquopy 17.2's 7.3–9.5 window | pinned by the Expo SDK 58 template; confirm on scaffold |
| Python (embedded) | 3.14 | Chaquopy 17.2 ships 64-bit interpreters for this line; yt-dlp requires ≥3.11. The build machine's Python 3.14 assembles the runtime. |
| minSdk | 29 — MediaStore needs no storage permission from API 29 | ADR-014 |
| compileSdk / targetSdk | 36 | matches installed platform |
| NDK | 27.x | 16 KB page-aligned native libs |
| ABIs | `arm64-v8a` (devices) and `x86_64` (emulator); `armeabi-v7a` dropped — ADR-007/015 | |

Pin the JVM for Gradle so the machine default cannot break builds:

```properties
# android/gradle.properties
org.gradle.java.home=C:\\Program Files\\Eclipse Adoptium\\jdk-21
org.gradle.jvmargs=-Xmx4g -Dfile.encoding=UTF-8
```

## 3. Chaquopy wiring

Chaquopy is applied to the **local Expo module**, never to `android/app`: the plugin may only be
applied to one module per app, and keeping it in the module means the app shell has no Python
knowledge (ADR-015).

```gradle
// modules/clipmate-downloader/android/build.gradle
buildscript {
    dependencies { classpath 'com.chaquo.python:gradle:17.2.0' }
}
plugins {
    id 'com.android.library'
    id 'expo-module-gradle-plugin'
}
apply plugin: 'com.chaquo.python'

android {
    defaultConfig { ndk { abiFilters 'arm64-v8a', 'x86_64' } }
}

chaquopy {
    defaultConfig {
        version = '3.14'
        pip { install 'yt-dlp==2026.12.6' }
    }
}
```

Notes:

- `buildPython` is omitted, so Chaquopy uses the build machine's `python` (3.14 here). The device
  gets the embedded runtime; the host interpreter is not shipped.
- yt-dlp ships as pure Python and pulls its own pure-Python dependencies (including `certifi`, which
  makes HTTPS work inside Chaquopy). FFmpeg comes from the AAR, never from a PyPI "ffmpeg" package.
- Pin the yt-dlp version. An unpinned install makes builds non-reproducible and can silently change
  extraction between two builds of the same commit.
- Expo autolinking discovers the module from `modules/`; no manual `settings.gradle` edit is needed.

## 4. Python bridge

One Kotlin object per module owns the interpreter and the worker pool. Python stays a thin module:

```text
modules/clipmate-downloader/android/src/main/python/clipmate/
    __init__.py
    bridge.py        entry points called by Kotlin: version(), extract(), download()
    extractor.py     yt-dlp info extraction, format normalisation
    downloader.py    stream download with progress hooks and cancellation
    errors.py        exception → error code mapping
```

Rules:

- `bridge.py` exposes named functions only. No `exec`, no eval, no path from JS into Python source.
- Every function returns a JSON string: `{"ok": true, "data": …}` or `{"ok": false, "error": …}`.
  Nothing Python-typed crosses the bridge.
- Kotlin passes an `EngineControl` instance into `download()`; the Python progress hook calls
  `onProgress(json)` and checks `isCancelled()` between chunks. That is the entire cancellation
  protocol.
- One interpreter per process. yt-dlp objects are not shared between jobs; concurrency is bounded by
  a fair semaphore whose permits follow the Settings value, enforced in Kotlin.
- The bridge is optional to JS (`requireOptionalNativeModule`): a build without the module reports
  `ENGINE_UNAVAILABLE` instead of pretending to download.

## 5. FFmpeg

The upstream `arthenica/ffmpeg-kit` project is retired and its artifacts were withdrawn. The chosen
artifact is a maintained LGPL fork:

```gradle
dependencies {
    implementation 'io.github.maitrungduc1410:ffmpeg-kit-min:9.0.2'
}
```

- The `min` AAR ships only `arm64-v8a` and `armeabi-v7a` native libraries. On an `x86_64` emulator
  `probe()` reports `ffmpegVersion: null`, format selection refuses merges with
  `MERGE_UNAVAILABLE`, and combined-stream videos still work. This is deliberate: no re-encoding
  fallback, no silent quality loss.
- Merge command is `-c copy` with explicit stream maps:
  `-i video -i audio -map 0:v:0 -map 1:a:0 -c copy out.mp4`.
- MP4 cannot hold every codec pair with stream copy. When the MP4 remux fails, the same streams are
  remuxed to MKV and the row records the real extension; there is no re-encode.
- Chapters come from a generated `ffmetadata` file (`-f ffmetadata -i ... -map_chapters N`). The
  only re-encode in the pipeline is the optional cover art, which is converted to MJPEG because
  neither MP4 nor Matroska accepts the WebP thumbnails yt-dlp commonly saves; media streams remain
  `-c copy`. Extras are attempted in a degrading ladder so a cover/subtitle failure cannot drop
  chapters.
- FFprobe is **not** used. The `min` variant does not bundle it, so the published file is inspected
  with Android's `MediaMetadataRetriever` (width/height/MIME) and `size` is read from MediaStore.
- Licence: LGPL variant avoids GPL codec obligations. Distribution still requires attribution and
  licence text in the About screen and `licences/`.

## 6. Storage and MediaStore

```text
temp:       cache/downloads/<jobId>/…          (yt-dlp output, deleted after completion/cancel)
published:  MediaStore.Video, RELATIVE_PATH = Movies/ClipMate/   (video)
            MediaStore.Audio, RELATIVE_PATH = Music/ClipMate/    (audio-only)
```

Publication, as implemented:

1. Download (and merge, if split) into app-private cache.
2. Pick the collection from the selection, not from the extension: an audio-only job inserts
   `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI`, everything else inserts
   `MediaStore.Video.Media.EXTERNAL_CONTENT_URI`. The `MIME_TYPE` comes from `MediaPaths`, so an
   audio-only WebM is `audio/webm`, never `video/webm`.
3. `RELATIVE_PATH` must belong to the collection: a video folder such as `Movies/ClipMate` is
   remapped to `Music/ClipMate` for audio (and a folder the provider rejects falls back to the
   collection default). MediaProvider throws `IllegalArgumentException` for a cross-collection
   path; that used to fail every audio download after the bytes had transferred.
4. Stream-copy bytes into the returned URI, then clear `IS_PENDING` (`MediaColumns.IS_PENDING`).
5. Read back size from the `AssetFileDescriptor` and width/height/MIME from
   `MediaMetadataRetriever`; audio rows do not record a resolution (cover art reports as a video
   track).
6. Emit `onFinished` with the URI; only then does TypeScript write `COMPLETED`.
7. Completed and explicitly cancelled jobs delete the temp directory; paused/failed jobs keep it
   for Resume (see §7).

Details that bite:

- Duplicate names: MediaStore may auto-rename. The emitted `displayName` is the requested name, so
  the system may show a suffixed variant; never assume it matches the title.
- Files created by the app are owned by it, so deletion via MediaStore works without
  `MANAGE_EXTERNAL_STORAGE`. Never request that permission.
- A wrong MIME breaks the system player and the share sheet; the mapper is `MediaPaths`, and the
  Saved screen re-derives the type from the MediaStore URI (audio vs video) because `webm` is
  ambiguous by extension alone.
- Filename sanitisation strips `/ \ : * ? " < > |`, control characters, collapses whitespace, caps
  at 80 characters and trims trailing dots/spaces.
- A failed copy deletes the pending MediaStore row so no invisible ghost remains.

## 7. Background execution

| Android version | Strategy | Constraint to respect |
|---|---|---|
| ≤ 13 | Foreground service (`dataSync`) + WorkManager fallback | notification required; start from a user action |
| 14 | User-initiated data transfer job (`JobScheduler`) | platform-preferred for user-started transfers; no timeout |
| 15 | Same, plus FGS time limits | `dataSync` FGS has a bounded runtime — long downloads must hand off, not extend |
| 16+ | Same, watch job quotas | long-running WorkManager work has quota limits |

Implementation notes:

- Start work from the Download tap (a user action), which is exactly the trigger these APIs expect.
- Notification channel `downloads` (`IMPORTANCE_LOW`, no sound), progress updates from the native
  side, actions: Cancel, Open app. Post the notification from Kotlin so it survives activity death.
  The progress notification mirrors the download card: content text is `12.3 MB of 45.6 MB (27%)`
  and the sub-text/big-text line carries `2.3 MB/s · 1m 12s left`. Byte/speed/ETA values come from
  the same progress event the card renders, formatted with the same rules as `format.ts`.
  A paused job has no worker and is not counted as active, so pausing the last download stops the
  foreground service and clears the notification instead of freezing it at the last percentage.
- `POST_NOTIFICATIONS` is requested at the first download intent, not at launch. If denied,
  downloads still run with an in-app indicator.
- Android 15's `dataSync` cap and Android 16 quotas are the reason progress must be resumable: on
  interruption the job becomes `paused` with `INTERRUPTED` and keeps its partial files instead of
  becoming a silent zombie; Resume continues them with yt-dlp `continuedl`.
- Work is never scheduled from JS timers, and never depends on the React tree being mounted.

## 8. Manifest surface (minimal, planned)

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
<uses-permission android:name="android.permission.WAKE_LOCK" /> <!-- only if measured necessary -->
```

Explicitly **not** requested: `MANAGE_EXTERNAL_STORAGE`, `READ_EXTERNAL_STORAGE`,
`WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_VIDEO`. The app writes its own media through MediaStore and
reads its own files by URI.

`android:enableOnBackInvokedCallback="true"` (predictive back) and
`android:localeConfig` are set once the UI exists. Cleartext HTTP is **not** enabled; all traffic is
HTTPS through yt-dlp.

## 9. Proof of concept — results

The native module has been written, but no row below has been run on hardware. Phase 2 must fill
this in on a physical ARM64 device; a row that is not green blocks the phase and keeps the Home
engine notice visible. An `x86_64` emulator can exercise the JS/Native boundary and combined-stream
downloads, but it is **not** evidence for FFmpeg (the `min` AAR has no x86_64 libraries) and is not
evidence for the ARM64 target at all.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Python runtime initialises in a dev build | ☐ | |
| 2 | `import yt_dlp` succeeds; version printed | ☐ | |
| 3 | `probe()` returns python, yt-dlp, ffmpeg versions to JS | ☐ | |
| 4 | Facebook public video metadata extracted | ☐ | |
| 5 | TikTok public video metadata extracted | ☐ | |
| 6 | Format list parsed and normalised (resolutions, codecs, sizes) | ☐ | |
| 7 | Format selection honours ceiling 1080/720/360 on real data | ☐ | |
| 8 | Real video downloaded end to end | ☐ | |
| 9 | Progress events reach JS with bytes, speed, ETA | ☐ | |
| 10 | Split streams merged by FFmpeg and playable | ☐ | |
| 11 | Output published to `Movies/ClipMate/` and plays in system player | ☐ | |
| 12 | Cancel stops work and leaves no partial file | ☐ | |
| 13 | Release (minified) build works on device | ☐ | |
| 14 | Cold start time and APK size recorded | ☐ | |
| 15 | Continuation/resume behaviour observed and documented | ☐ | |

Record: device model, Android version, ABI, APK size per ABI, time from `extract` start to first
progress event, peak native memory.

## 10. Known risks

| Risk | Impact | Mitigation |
|---|---|---|
| Chaquopy runtime init slow / memory heavy | poor first-download UX | measure in POC; lazy-init on first download |
| yt-dlp extractor breakage (platform changes) | downloads fail | pin, ship updates, error copy points to "update app" |
| FFmpeg fork abandonment | merge stage unsupported | pin exact AAR, keep merge optional (single-file formats still work) |
| 16 KB page requirement | app rejected / crashes on newer devices | NDK 27 builds, verify with `zipalign`/16 KB check |
| Package size (Python + FFmpeg + yt-dlp) | store limits, download size | `arm64-v8a` only initially; measure per ABI |
| Foreground service time limits (API 35) | long downloads killed | hand off to JobScheduler; resumable jobs |
| Device unavailable during development | cannot verify | POC and release gating requires a physical device |

## 11. Bundled components and licences (to finalise in Phase 2)

| Component | Licence | Obligation |
|---|---|---|
| Python (Chaquopy runtime) | PSF | include licence notice |
| Chaquopy | MIT | notice |
| yt-dlp | Unlicense | none, still credited |
| FFmpeg / FFmpegKit fork | LGPL-3.0 (variant dependent) | licence text, offer to relink, no static GPL libs |
| React Native / Expo | MIT | notices |
| NativeWind, RN Reusables, lucide | MIT / ISC | notices |

`licences/` in the repo plus an in-app licences screen will list these with exact versions.
