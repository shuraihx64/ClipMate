# Android Integration

**Status:** architecture and constraints agreed in Phase 1. **Nothing here is verified on a device
yet.** The Phase 2 proof of concept fills the results table in §9; until then every claim below is a
plan with a source.

---

## 1. What runs natively, and why

| Concern | Where | Reason |
|---|---|---|
| Python runtime | Chaquopy in `android/app` | yt-dlp is Python; no supported standalone aarch64 binary |
| Extraction / download | yt-dlp inside the embedded interpreter | official extractors, format metadata, progress hooks |
| Audio+video merge | FFmpegKit fork (LGPL) | remux without re-encoding |
| Publication to shared storage | MediaStore (Kotlin) | scoped storage, no broad permission |
| Background survival | JobScheduler / foreground service | JS timers do not survive backgrounding |
| Bridge to JS | Expo Modules API (Kotlin) | typed functions and events |

Everything else — screens, state, database, settings — stays in TypeScript.

## 2. Toolchain requirements

| Requirement | Value | Note |
|---|---|---|
| JDK | 17 or 21 | JDK 26 present on the dev machine is **not** supported by AGP/Gradle |
| AGP | inside Chaquopy 17.2's 7.3–9.5 window | pinned by the Expo SDK 58 template; confirm on scaffold |
| Python (embedded) | 3.11, 3.12, 3.13, 3.14 or 3.15 | yt-dlp requires ≥3.11; pick the lowest that works (smallest runtime) |
| minSdk | 24 (Chaquopy floor); likely 26+ once background APIs settle | ADR-008 |
| compileSdk / targetSdk | 36 | matches installed platform |
| NDK | 27.x | 16 KB page-aligned native libs |
| ABIs | `arm64-v8a` first; `armeabi-v7a` only if measured acceptable | ADR-007 |

Pin the JVM for Gradle so the machine default cannot break builds:

```properties
# android/gradle.properties
org.gradle.java.home=C:\\Program Files\\Eclipse Adoptium\\jdk-21
org.gradle.jvmargs=-Xmx4g -Dfile.encoding=UTF-8
```

## 3. Chaquopy wiring (planned)

```gradle
// android/app/build.gradle
plugins {
    id 'com.android.application'
    id 'com.chaquo.python'
}

android {
    defaultConfig {
        ndk { abiFilters 'arm64-v8a' }
    }
}

chaquopy {
    defaultConfig {
        version = '3.12'
        buildPython 'C:/Users/<you>/AppData/Local/Programs/Python/Python312/python.exe'
        pip {
            // pinned, verified versions — not ranges
            install 'yt-dlp==<pinned>'
        }
    }
}
```

Notes:

- `buildPython` only needs to exist on the build machine; the device gets the embedded runtime.
- yt-dlp ships as pure Python, so a wheel is fine. Do **not** assume `ffmpeg-python` or a PyPI
  package called `ffmpeg` provides a binary — it does not. FFmpeg comes from the AAR.
- Pinning matters: an unpinned `pip install yt-dlp` makes builds non-reproducible and can silently
  break extraction between two builds of the same commit.
- Build offline-safety: verify the app starts with no network and `probe()` still returns versions.

## 4. Python bridge design (planned)

A single Kotlin object owns the interpreter; Python code is a thin, testable module:

```text
android/app/src/main/python/grabber/
    __init__.py
    bridge.py        entry points called by Kotlin
    extractor.py     yt-dlp info extraction, format normalisation
    downloader.py    download with hooks, cancellation token, atomic output
    errors.py        exception → error code mapping
```

Rules:

- `bridge.py` exposes named functions only (`extract`, `download`, `version`). No `exec`, no eval,
  no path from JS into Python source.
- Every call is wrapped so a Python exception becomes `{ code, message, retryable }`; the raw
  traceback goes to logcat in debug builds with URLs redacted.
- One interpreter per process. yt-dlp objects are not shared between jobs; concurrency is bounded by
  the settings value and enforced in Kotlin.
- Cancellation is a cooperative flag checked by the progress hook, plus interrupting the HTTP read.

## 5. FFmpeg

The upstream `arthenica/ffmpeg-kit` project is retired and its artifacts were withdrawn. Use a
maintained fork that publishes to Maven Central, LGPL variant only:

```gradle
dependencies {
    implementation 'io.github.maitrungduc1410:ffmpeg-kit-min:9.0.2' // candidate, verify
}
```

- Merge command is stream copy: `-c copy -movflags +faststart`. No re-encode.
- The exact fork and package variant are chosen in Phase 2 by measurement (size, codecs needed,
  licence). This document and ADR-002 are updated with the decision.
- FFprobe (where the variant provides it) validates the merged output: duration > 0, a video stream
  exists, a container the platform can play.
- Licence: LGPL variant avoids GPL codec obligations. Because we only remux, GPL-only encoders
  (x264/x265) are not needed. Distribution still requires attribution and licence text in the About
  screen and `licences/`.

## 6. Storage and MediaStore

```text
temp:       app-private cache/downloads/<jobId>/<file>.part      (yt-dlp output)
published:  MediaStore.Video, RELATIVE_PATH = Movies/Grabber/    (user-visible)
```

Publication steps (planned):

1. Download and merge into app-private temp.
2. Insert into `MediaStore.Video.Media` with `DISPLAY_NAME` (sanitised, unique), `MIME_TYPE`,
   `RELATIVE_PATH=Movies/Grabber`, `IS_PENDING=1`.
3. Stream-copy bytes into the returned URI.
4. Clear `IS_PENDING`; read back size and MIME.
5. Persist `file_uri`, `file_size`, `actual_resolution` on the job; only now `COMPLETED`.
6. Delete temp directory.

Details that bite:

- Duplicate names → MediaStore auto-renames; capture the returned `DISPLAY_NAME`, don't assume.
- Files created by the app are owned by it, so deletion via MediaStore works without
  `MANAGE_EXTERNAL_STORAGE`. Never request that permission.
- MIME must be `video/mp4` or `video/x-matroska` to match the container; a wrong MIME breaks sharing.
- Filename sanitisation: strip `/ \ : * ? " < > |`, control chars, leading dots, trailing spaces and
  dots; cap title length; append a short job id when a collision is likely.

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
- `POST_NOTIFICATIONS` is requested at the first download intent, not at launch. If denied,
  downloads still run with an in-app indicator.
- Android 15's `dataSync` cap and Android 16 quotas are the reason progress must be resumable: on
  interruption the job becomes `FAILED(INTERRUPTED)` (or `PAUSED` where resume is real) rather than a
  silent zombie.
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

Phase 2 must fill this in on a physical ARM64 device. A row that is not green blocks the phase.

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
| 11 | Output published to `Movies/Grabber/` and plays in system player | ☐ | |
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
