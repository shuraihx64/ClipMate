# Grabber

**Save videos your way.**

Grabber is a local-first Android app for downloading **public Facebook and TikTok videos** using the
official [yt-dlp](https://github.com/yt-dlp/yt-dlp) extractors. Paste a link, tap **Download**, and
the video lands in your library — at the quality you chose once in Settings.

No accounts. No backend. No telemetry. No fake progress. Links never leave your device.

> **Accent:** `#F97316` &nbsp;·&nbsp; **Themes:** Light / Dark / AMOLED / Follow system

---

## Why Grabber

- **One gesture, not a workflow.** Home is built for speed: paste a link, download, done. No quality
  picker, no format screen, no confirmation dialog.
- **Real engine, not a wrapper around nothing.** Grabber uses a native Kotlin + Chaquopy + yt-dlp +
  FFmpeg pipeline. If the engine isn't proven on device, the app says so instead of pretending.
- **Local-first by design.** Settings, history, and saved metadata live on-device in SQLite. Saved
  files are published to `Movies/Grabber/` via MediaStore so they remain usable outside the app.
- **Honest boundaries.** Public content only. No DRM bypass, no login-wall bypass, no private-content
  access, no watermark removal.

---

## Product flow

### Home
- Paste or share a public Facebook/TikTok URL.
- URL is validated before work starts (supported platform, normalized URL, duplicate handling).
- Tap **Download** and the job starts immediately using your saved Settings.
- Live job cards show progress, speed/ETA when available, and clear error states.

### Saved
- A local library of completed downloads with thumbnail, title, platform, resolution, size, duration,
  and date.
- Play, share, open with, copy source URL, or delete.
- Search, filter by platform, and sort without leaving the device.

### Settings
- **Quality ceiling:** Best / 2160p / 1440p / 1080p / 720p / 480p / 360p.
- **Container:** MP4 / MKV / Auto.
- **Output options:** subtitles, metadata, thumbnail embedding.
- **Download behavior:** Wi-Fi only, concurrency, storage destination.
- **Appearance:** Light / Dark / AMOLED / Follow system.

The quality setting is a **ceiling** — Grabber never silently downloads a higher resolution than you
configured.

---

## Status

**Phases 3–7 are implemented in code. Native device proof is still outstanding.**

The UI, theme system, URL validation, format selection, SQLite layer, download manager, Saved
library, and Phase 7 foreground-service/notification groundwork are built and covered by tests.
The Kotlin/Chaquopy downloader module exists, but it has **not** been compiled and proven on a
physical ARM64 device yet. Until `probe()` returns real engine versions, the app reports the engine
as unavailable instead of faking a download.

| Phase | Scope | State |
|---|---|---|
| 1 | Repository, documentation, agent skills | ✅ Done |
| 2 | Native yt-dlp + FFmpeg proof of concept on a physical ARM64 device | ⏸ Blocked — no device attached; local Windows build fails on long CMake paths |
| 3 | Expo application scaffold, router, NativeWind, design tokens | ✅ Done |
| 4 | Home / Saved / Settings UI and themes | ✅ Done |
| 5 | SQLite migrations, repositories, Zustand integration | ✅ Done |
| 6 | Downloader integration, format selection, progress, cancel | 🟡 Code complete; unproven on device |
| 7 | Background execution, notifications, MediaStore | 🟡 Code complete; unproven on device |
| 8 | Test matrix, profiling, recovery hardening | ⬜ Planned |
| 9 | Icon, splash, signing, APK/AAB release | ⬜ Planned |

Phase 2 is the hard gate for downloader claims. A download only counts when it has been observed on a
real ARM64 Android device (recorded in ADR-012 / ADR-015).

---

## Tech stack

| Layer | Choice |
|---|---|
| App runtime | Expo SDK 58, React Native, TypeScript (`strict`) |
| Navigation | Expo Router (file-based tabs) |
| Styling / UI | NativeWind, React Native Reusables, lucide-react-native |
| State | Zustand (UI/live state only) |
| Persistence | expo-sqlite with versioned migrations |
| Validation | Zod at external boundaries |
| Native engine | Kotlin + Expo Modules API |
| Python runtime | Chaquopy 17.2 |
| Extraction | yt-dlp (official extractors) |
| Media processing | FFmpegKit fork (LGPL), remux with `-c copy` |

Details: [`docs/TECH_STACK.md`](docs/TECH_STACK.md) · [`docs/DECISIONS.md`](docs/DECISIONS.md)

---

## Project structure

```text
src/
  app/                 Expo Router routes (thin composition only)
  components/          UI primitives + feature UI
  features/            downloader, saved, settings use cases
  hooks/               reusable hooks
  stores/              Zustand stores (live mirrors / UI state)
  lib/                 database, theme, validation, utils
modules/
  grabber-downloader/  Kotlin Expo module: Chaquopy, yt-dlp, FFmpeg, MediaStore
android/               committed native Android project
docs/                  product, architecture, decisions, testing, release
.agents/skills/        local agent skill for this repository
```

Architecture rules: [`AGENTS.md`](AGENTS.md) · [`RULES.md`](RULES.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

---

## Getting started

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22 LTS+ | `node -v` |
| JDK | **17 or 21** | Gradle/AGP reject JDK 26; pin with `org.gradle.java.home` in `~/.gradle/gradle.properties` if needed |
| Android SDK | API 37 platform + build-tools | `ANDROID_HOME` must be set |
| NDK | 27.x | Required by the native module / FFmpeg artifacts |
| Android device | Physical ARM64, USB debugging | Emulators are not accepted for downloader or release verification |

### Install & run

```bash
npm install
npx expo run:android
```

> Expo Go is **not** supported. Grabber requires a development/release build because it includes a
> custom native module.

### Quality gates

```bash
npm run lint
npm run typecheck
npm test
```

### Native / release build

```bash
cd android && ./gradlew :app:assembleRelease
```

Use `npx expo install <pkg>` for Expo-managed dependencies (never plain `npm install`) so versions
stay aligned with the SDK. Build/signing details: [`docs/BUILD_AND_RELEASE.md`](docs/BUILD_AND_RELEASE.md).

---

## Documentation

| Document | What it covers |
|---|---|
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | Product requirements and acceptance criteria |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layers, module boundaries, data flow |
| [`docs/TECH_STACK.md`](docs/TECH_STACK.md) | Dependencies, versions, rationale |
| [`docs/UI_UX_GUIDELINES.md`](docs/UI_UX_GUIDELINES.md) | Tokens, palettes, components, accessibility |
| [`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md) | Chaquopy, yt-dlp, FFmpeg, MediaStore, background work |
| [`docs/DOWNLOAD_ENGINE.md`](docs/DOWNLOAD_ENGINE.md) | Extraction, format selection, progress, cancellation, recovery |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Tables, indexes, migrations |
| [`docs/SECURITY_AND_PRIVACY.md`](docs/SECURITY_AND_PRIVACY.md) | Permissions, data handling, logging rules |
| [`docs/TESTING.md`](docs/TESTING.md) | Test strategy, fixtures, device matrix |
| [`docs/BUILD_AND_RELEASE.md`](docs/BUILD_AND_RELEASE.md) | Environment, signing, APK/AAB |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Architecture decision records |
| [`AGENTS.md`](AGENTS.md) · [`RULES.md`](RULES.md) | Contributor/agent instructions and enforceable rules |

---

## Safety & scope

Grabber is built for content you are permitted to download.

- ✅ Public Facebook and TikTok URLs supported by yt-dlp extractors.
- ✅ Local processing, local storage, local history.
- ❌ No DRM bypass.
- ❌ No login-wall or private-content bypass.
- ❌ No watermark removal, cropping, or attribution disguise.
- ❌ No backend, account system, or telemetry.

If an extractor only offers a watermarked rendition, that is the rendition Grabber saves. You are
responsible for respecting creators' rights and each platform's terms of service.

---

## License

A project license has not been chosen yet (see [`docs/DECISIONS.md`](docs/DECISIONS.md), ADR-010).
Bundled third-party components keep their own licenses; see
[`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md).
