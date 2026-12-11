# Android integration — condensed reference

Full detail: `docs/ANDROID_INTEGRATION.md`. POC results land in that document's §9 table.

## Build facts (verified 2026-12-09)

| Fact | Value |
|---|---|
| yt-dlp requires | Python ≥ 3.11 |
| Chaquopy 17.2 supports | Python 3.10–3.15, AGP 7.3–9.5, minSdk 24 |
| Gradle JDK | 17 or 21 — **JDK 26 fails** |
| Upstream FFmpegKit | retired, artifacts withdrawn → use a pinned maintained fork |
| Expo SDK | 58 |
| Installed SDK platform / NDK | 36 / 27.1.x |

## Chaquopy

```gradle
plugins { id 'com.chaquo.python' }
chaquopy {
  defaultConfig {
    version = '3.12'
    buildPython '<host python 3.12 path>'
    pip { install 'yt-dlp==<pinned>' }
  }
}
```

- Pin versions; never `pip install yt-dlp` unpinned.
- Pure-Python only; no native wheels.
- One interpreter per process; Python modules expose named functions, no `exec`/`eval`.
- Cold start and memory are measured in the POC, not assumed.

## FFmpeg

- LGPL variant from a maintained fork, exact version pinned.
- Merge with `-c copy -movflags +faststart`; no re-encoding.
- If FFmpeg is unavailable, single-file formats must still work and merge cases fail clearly.
- Attribution and licence text required in-app.

## MediaStore publishing

```text
temp   : cacheDir/downloads/<jobId>/…
publish: MediaStore.Video.Media with RELATIVE_PATH=Movies/Grabber, IS_PENDING=1
         → stream bytes → clear IS_PENDING → read back size/MIME → persist URI
```

- No `MANAGE_EXTERNAL_STORAGE`, no legacy read/write storage permissions.
- MIME must match container (`video/mp4`, `video/x-matroska`).
- MediaStore may rename on collision — capture the assigned `DISPLAY_NAME`.
- Sanitise titles (`/ \ : * ? " < > |`, control chars, leading dots, trailing spaces/dots, length cap).

## Background execution

| Android | Strategy |
|---|---|
| ≤ 13 | foreground service (`dataSync`) + WorkManager fallback |
| 14 | user-initiated data transfer job (JobScheduler) |
| 15 | same, but hand off instead of stretching the `dataSync` time limit |
| 16+ | same, respecting job quotas |

- Start from the user's Download tap; post notification natively with Cancel/Open actions.
- `POST_NOTIFICATIONS` requested at first download intent, never at launch.
- Everything must reconcile after process death — see the startup sequence in
  `references/architecture.md`.

## Device requirements

Physical ARM64 device, USB debugging. Emulators are not acceptable evidence for Chaquopy
performance, MediaStore behaviour, or release packaging. Test API ≤13, 14, 15, 16+, debug and
minified release.
