<p align="center">
  <img src="assets/images/app-icon.png" alt="ClipMate logo" width="120" style="border-radius: 24px;" />
</p>

<h1 align="center">ClipMate</h1>

<p align="center">
  <strong>Paste a link. Save the media. Keep it local.</strong><br/>
  An Android video & audio downloader powered by <code>yt-dlp</code> + FFmpeg, built with Expo and React Native.
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white" />
  <img alt="Expo SDK" src="https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white" />
  <img alt="React Native" src="https://img.shields.io/badge/React_Native-0.88-20232A?logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Engine" src="https://img.shields.io/badge/Engine-yt--dlp_%2B_FFmpeg-F97316" />
  <img alt="Privacy" src="https://img.shields.io/badge/Privacy-Local--first-10B981" />
  <img alt="License" src="https://img.shields.io/badge/License-GPL--3.0--or--later-3B82F6" />
</p>

<p align="center">
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-why-clipmate">Why ClipMate</a> •
  <a href="#-features">Features</a> •
  <a href="#-how-it-works">How It Works</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-project-status">Status</a> •
  <a href="#-docs">Docs</a>
</p>

> [!IMPORTANT]
> **ClipMate is for public content you own or have permission to download.**  
> It does **not** bypass DRM, login walls, private content, or paywalls. It does **not** remove watermarks.

---

## 📱 Screenshots

<p align="center">
  <img src="docs/screenshots/1.png" alt="ClipMate screenshot 1" width="240" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/2.png" alt="ClipMate screenshot 2" width="240" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/3.png" alt="ClipMate screenshot 3" width="240" />
</p>

## ✨ Why ClipMate

Most downloader apps make the simple case annoying: popups, fake buttons, quality mazes, shady redirects.

ClipMate is built around one clean flow:

**Paste a public link → pick Video/Audio + quality → download → saved to your device.**

No account. No backend. No telemetry. The URL stays on your device.

## 🚀 Features

### 🏠 Home
- **Paste a public `https://` link** and download as video or audio.
- **Quality picker before download** with available formats and size hints (when provided by the source).
- **Video options:** preferred quality (`Best`, `2160p` → `360p`) and container (`MP4` / `MKV`).
- **Audio options:** quality (`Best`, `320 / 192 / 128 / 64 kbps`) and format (`M4A` / `MP3` / `Opus`).
- **Real progress UI:** one overall progress bar, transferred/total size, speed, ETA, and a clear `Finalizing...` state.
- **Job controls:** Pause, Resume, Cancel, Retry, Dismiss.
- **Smart validation:** normalizes URLs, strips tracking params, blocks local/private hosts, and prevents duplicate active downloads.
- **Recently saved card:** quick access to the latest completed download.

### 📚 Saved
- Local library of completed downloads.
- Shows title, source, duration, size, resolution/date metadata.
- Actions: **Play/Open**, **Share**, **Copy source link**, **Remove from history**, **Delete file**.
- Filter by **All / Video / Audio** with live count and size totals.
- Clear saved history (with confirmation).

### ⚙️ Settings

| Category | Options |
|---|---|
| **Appearance** | Theme (`System` / `Light` / `Dark` / `AMOLED`), font size |
| **Video** | Preferred quality (`Best`, `2160p`–`360p`), format (`MP4` / `MKV`) |
| **Audio** | Preferred quality (`Best`, `320 / 192 / 128 / 64 kbps`), format (`M4A` / `MP3` / `Opus`) |
| **Downloads** | Simultaneous downloads (1–3), Wi-Fi only, subtitles, chapters, metadata embed, thumbnail embed |
| **Storage** | Save location (SAF folder picker), clear failed jobs, clear saved history |
| **About** | App version/update check, download engine info, licences & third-party notices |

### 🔧 Under the hood
- **Real native engine:** Kotlin Expo module + Chaquopy (embedded Python) + `yt-dlp` + FFmpeg. No mock downloads.
- **Pause/Resume that actually resumes:** active downloads can be paused and continued; interrupted jobs keep partial temp data when possible.
- **MediaStore publishing:** finished files are published to device storage.
- **Default save location:** `Download/ClipMate/Video` and `Download/ClipMate/Audio` (separate folders).
- **Audio handled as audio:** audio-only downloads publish to the audio collection with proper MIME types.
- **Post-processing:** FFmpeg remux/merge (`-c copy` where possible), metadata/thumbnail/chapter embedding when enabled.
- **Foreground progress notifications:** native download notification mirrors real progress and is cleaned up on cancel/fail/pause/complete.
- **Local-first:** SQLite for settings/history, Zustand for live app state, no cloud sync.

## 🧠 How It Works

```text
Paste / share URL
  -> validate + normalize
  -> inspect available formats (yt-dlp)
  -> user picks Video/Audio + quality
  -> DownloadManager creates & tracks a job (SQLite + Zustand)
  -> native Kotlin/Python engine downloads via yt-dlp
  -> FFmpeg merges/remuxes/embeds metadata when needed
  -> file is published via Android MediaStore
  -> progress, pause, resume, errors, and completion update live in the UI
```

## 🔗 Supported Links

ClipMate is built around public media URLs supported by **yt-dlp extractors**. That includes common sites like **YouTube, TikTok, Facebook, Instagram, X, Reddit** and many more.

The app validates public `https://` URLs, but actual availability depends on the source (public access, geo/rate limits, extractor support, format availability).

## 🧰 Tech Stack

| Layer | Tech |
|---|---|
| **App** | Expo SDK 58, React Native 0.88, TypeScript (strict) |
| **Navigation** | Expo Router (file-based tabs) |
| **UI** | NativeWind, React Native Reusables / RN primitives, Reanimated, Lucide icons, Inter font |
| **State** | Zustand |
| **Local DB** | expo-sqlite (versioned migrations) |
| **Validation** | Zod |
| **Native bridge** | Kotlin Expo Module |
| **Download runtime** | Chaquopy (embedded Python) + yt-dlp |
| **Media processing** | FFmpegKit fork (LGPL), remux with `-c copy` |
| **Android system** | MediaStore, SAF, foreground service notifications |

## 🛠️ Getting Started

### Prerequisites

- **Node.js** + npm
- **JDK 17 or 21** (JDK 26 is not supported for the current Gradle/AGP setup)
- **Android SDK / Android Studio**
- A real **Android ARM64 device** for actual download verification

> **Expo Go is not supported.** ClipMate includes a custom native module, so use a development build or release build.

### Install

```bash
npm install
```

### Run (development build)

```bash
npx expo run:android
```

### Quality checks

```bash
npm run lint
npm run typecheck
npm test
```

### Build a release APK

```powershell
cd android
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

APK output:

```text
android/app/build/outputs/apk/release/ClipMate-v1.0.0-arm64-v8a-release.apk
```

If you hit the Windows RN/CMake long-path `ninja: error: mkdir(...)` issue, build from a short working path (e.g. a junction), or enable Windows long paths and clean the build output.

### Useful commands

```bash
npx expo install <package>   # use for Expo-managed dependencies
npx expo-doctor
```

## 📁 Project Structure

```text
src/
  app/                 Expo Router screens (thin composition)
  components/          UI building blocks (home, saved, settings, shared, ui)
  features/            Domain logic (downloader, saved, settings)
  hooks/               Reusable hooks
  stores/              Zustand stores
  lib/                 DB, theme, validation, utilities
  types/               Shared TypeScript types

modules/
  clipmate-downloader/  Kotlin Expo module (yt-dlp/Chaquopy/FFmpeg/MediaStore)

android/               Native Android project
docs/                  Product/architecture/engineering docs
website/               Static product website (Astro)
```

## 📌 Project Status

Core app and downloader flows are implemented (URL validation, format selection, download/progress, pause/resume, notifications, MediaStore publish, Saved library, Settings, theming).

**Important:** a download is only considered *working* when it is verified on a real ARM64 Android device. Native engine changes require rebuilding/installing the APK (JS reload is not enough).

| Phase | Scope | Status |
|---|---|---|
| **1** | Repository, docs, agent skills | ✅ Done |
| **2** | Native `yt-dlp` + FFmpeg proof on physical ARM64 device | ⏳ Pending device proof |
| **3** | Expo scaffold, routing, styling, theme tokens | ✅ Done |
| **4** | Home / Saved / Settings UI | ✅ Done |
| **5** | SQLite schema, migrations, repos, store wiring | ✅ Done |
| **6** | Downloader integration, format selection, progress, cancel/pause/resume | 🟡 Code complete (device proof pending) |
| **7** | Background/notifications/MediaStore groundwork | 🟡 Code complete (device proof pending) |
| **8** | Full test matrix, profiling, recovery hardening | ⏳ Planned |
| **9** | Final polish, signing, APK/AAB release | ⏳ Planned |

## 🌐 Website

A static product website lives in [`website/`](website/) (Astro + TypeScript + Tailwind CSS). It is isolated from the mobile app and excluded from the app's TypeScript, ESLint, Jest and Metro checks.

```bash
cd website
npm install
npm run dev
```

See [`website/README.md`](website/README.md) for build/check commands and GitHub Pages deployment.

## 📚 Docs

- [Product Spec](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Tech Stack](docs/TECH_STACK.md)
- [Android Integration](docs/ANDROID_INTEGRATION.md)
- [Download Engine](docs/DOWNLOAD_ENGINE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [UI/UX Guidelines](docs/UI_UX_GUIDELINES.md)
- [Security & Privacy](docs/SECURITY_AND_PRIVACY.md)
- [Testing](docs/TESTING.md)
- [Build & Release](docs/BUILD_AND_RELEASE.md)
- [Decisions (ADRs)](docs/DECISIONS.md)
- [Agent Instructions](AGENTS.md)
- [Engineering Rules](RULES.md)

## 🤝 Contributing

1. Read [`AGENTS.md`](AGENTS.md)
2. Read [`RULES.md`](RULES.md)
3. Read the relevant doc in [`docs/`](docs/)
4. Keep changes scoped, typed, and test-backed
5. Update docs/changelog when behavior changes

## ⚖️ Legal / Responsible Use

- Download only content you own or have permission to download.
- Respect creators' rights and platform terms of service.
- ClipMate does not provide DRM circumvention or private-content bypass features.

## 📄 License

ClipMate is licensed under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).

Third-party components (including `yt-dlp`, FFmpegKit fork, and other dependencies) keep their own licenses.

See:
- [`LICENSE`](LICENSE)
- [`docs/DECISIONS.md`](docs/DECISIONS.md) (ADR-010)
- [`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md)
- [`licences/THIRD_PARTY_NOTICES.md`](licences/THIRD_PARTY_NOTICES.md)
- In-app **Settings > About > Licences**

---

<p align="center">
  Made with ❤️ from Sri Lanka
</p>
