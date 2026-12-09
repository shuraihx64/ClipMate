# Grabber

Save videos your way.

Grabber is an Android app for downloading videos from **public Facebook and TikTok links** with the
official [yt-dlp](https://github.com/yt-dlp/yt-dlp) extractors. Paste a link, tap Download, and the
video lands in your library at the quality you configured once in Settings.

No account. No backend. No telemetry. Nothing you paste leaves the device.

<p align="center">
  <strong>Accent #F97316 · Light · Dark · AMOLED</strong>
</p>

---

## Status

**Phases 3-7 are implemented in code; the native build and device proof are still outstanding.**
The interface, theme system, URL validation, format selection, SQLite layer, download manager, Saved
library, and the Phase 7 foreground-service/notification groundwork are built and covered by tests.
The Kotlin/Chaquopy module is written but has not been compiled or run on a device, so the app still
reports the engine as unavailable instead of faking progress.

| Phase | Scope | State |
|---|---|---|
| 1 | Repository, documentation, agent skills | ✅ done |
| 2 | Native yt-dlp + FFmpeg proof of concept on a physical ARM64 device | ⏸ blocked — no device attached and the local Windows build fails on long CMake paths |
| 3 | Expo application scaffold, router, NativeWind, design tokens | ✅ done |
| 4 | Home / Saved / Settings UI and themes | ✅ done — Activity and Saved are wired to real rows |
| 5 | SQLite migrations, repositories, Zustand integration | ✅ done — schema v1, boot gate, settings mirror |
| 6 | Downloader integration, format selection, progress, cancel | 🟡 manager and native module written; unbuilt and unproven on device |
| 7 | Background execution, notifications, MediaStore | 🟡 MediaStore, foreground service (`dataSync`), and `downloads` notifications written; unbuilt and unproven on device |
| 8 | Test matrix, profiling, recovery hardening | ⬜ |
| 9 | Icon, splash, signing, APK/AAB release | ⬜ |

Phase 2 remains the gate for anything downloader-related. A download only counts as done when it has
been observed on a physical ARM64 device; the Home notice stays until `probe()` returns versions.
Recorded as ADR-012 and ADR-015.

---

## What it will do

- **Home** — paste or share a link into Grabber, tap Download, downloading starts immediately.
  No quality dialog, no format screen, no confirmation step.
- **Saved** — every finished video with thumbnail, title, platform, resolution, size, duration and
  date. Play, share, open with, copy source URL, delete. Search, filter by platform, sort.
- **Settings** — quality ceiling (Best / 2160 / 1440 / 1080 / 720 / 480 / 360), container
  (MP4 / MKV / auto), subtitles, metadata, thumbnail embedding, Wi-Fi only, concurrency, storage
  destination, and theme (Light / Dark / AMOLED / Follow system).

Saved files go to `Movies/Grabber/` through MediaStore, so they remain usable outside the app.

---

## Tech stack

Expo SDK 58 · React Native · TypeScript (strict) · Expo Router · NativeWind ·
React Native Reusables · lucide-react-native · Zustand · expo-sqlite · Zod ·
Kotlin + Expo Modules API · Chaquopy 17.2 (Python) · yt-dlp · FFmpegKit fork (LGPL).

Rationale and verified constraints: [`docs/TECH_STACK.md`](docs/TECH_STACK.md) and
[`docs/DECISIONS.md`](docs/DECISIONS.md).

---

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22 LTS or newer | `node -v` |
| JDK | **17 or 21** | Gradle/AGP reject JDK 26 — pin with `org.gradle.java.home` in the user-level `~/.gradle/gradle.properties` |
| Android SDK | API 37 platform + build-tools | `ANDROID_HOME` must point at it; Gradle installs missing pieces |
| NDK | 27.x | Required by the native module and FFmpeg artifacts |
| Device | Physical ARM64, USB debugging | Emulators are not accepted for downloader or release verification |

---

## Development

```bash
npm install
npx expo run:android          # development build (Expo Go is not supported)
npm run lint && npm run typecheck && npm test

cd android && ./gradlew :app:assembleRelease   # release APK
```

Expo-managed packages are installed with `npx expo install`, never `npm install`, so versions stay
matched to the SDK. The native `android/` project is committed deliberately; see ADR-004.

Build, signing and release steps: [`docs/BUILD_AND_RELEASE.md`](docs/BUILD_AND_RELEASE.md).

---

## Documentation

| Document | Contents |
|---|---|
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | Product requirements and acceptance criteria |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layers, module boundaries, data flow |
| [`docs/TECH_STACK.md`](docs/TECH_STACK.md) | Dependencies, versions, why each was chosen |
| [`docs/UI_UX_GUIDELINES.md`](docs/UI_UX_GUIDELINES.md) | Tokens, palettes, components, accessibility |
| [`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md) | Chaquopy, yt-dlp, FFmpeg, MediaStore, background work |
| [`docs/DOWNLOAD_ENGINE.md`](docs/DOWNLOAD_ENGINE.md) | Extraction, format selection, progress, cancellation, recovery |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Tables, indexes, migrations |
| [`docs/SECURITY_AND_PRIVACY.md`](docs/SECURITY_AND_PRIVACY.md) | Permissions, data handling, logging rules |
| [`docs/TESTING.md`](docs/TESTING.md) | Test strategy, fixtures, device matrix |
| [`docs/BUILD_AND_RELEASE.md`](docs/BUILD_AND_RELEASE.md) | Environment, signing, APK/AAB |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Architecture decision records |
| [`AGENTS.md`](AGENTS.md) · [`RULES.md`](RULES.md) | Instructions and enforceable rules for contributors and agents |

Project-specific agent skill: [`.agents/skills/grabber-project/SKILL.md`](.agents/skills/grabber-project/SKILL.md).

---

## Scope and conduct

Grabber downloads content the user is permitted to download, from public URLs, using yt-dlp's own
extractors. It does **not** bypass DRM, logins, private-content restrictions or access controls, and
it does **not** remove, crop or disguise watermarks or attribution. When an extractor offers only a
watermarked rendition, that is the rendition Grabber saves. You are responsible for respecting the
rights of the content you download.

Use of the app is also subject to each platform's terms of service.

---

## Licence

Not yet chosen — recorded as an open item in [`docs/DECISIONS.md`](docs/DECISIONS.md) (ADR-010).
Bundled third-party components carry their own licences, listed in
[`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md).
