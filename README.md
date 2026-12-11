```{=html}
<p align="center">
```
`<img src="assets/images/app-icon.png" alt="ClipMate app icon" width="120" />`{=html}
```{=html}
</p>
```
```{=html}
<h1 align="center">
```
ClipMate
```{=html}
</h1>
```
```{=html}
<p align="center">
```
`<strong>`{=html}Save public videos and audio, locally and
honestly.`</strong>`{=html}`<br/>`{=html} An Android media downloader
powered by `<code>`{=html}yt-dlp`</code>`{=html} + FFmpeg, built with
Expo and React Native.
```{=html}
</p>
```
```{=html}
<p align="center">
```
`<img alt="Platform" src="https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white" />`{=html}
`<img alt="Expo SDK" src="https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white" />`{=html}
`<img alt="React Native" src="https://img.shields.io/badge/React_Native-0.88-20232A?logo=react&logoColor=61DAFB" />`{=html}
`<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" />`{=html}
`<img alt="Engine" src="https://img.shields.io/badge/Engine-yt--dlp_%2B_FFmpeg-F97316" />`{=html}
`<img alt="Links" src="https://img.shields.io/badge/Links-1000%2B_sites-F97316" />`{=html}
`<img alt="Privacy" src="https://img.shields.io/badge/Privacy-Local--first-10B981" />`{=html}
```{=html}
</p>
```
```{=html}
<p align="center">
```
`<a href="#-highlights">`{=html}Highlights`</a>`{=html} •
`<a href="#-features">`{=html}Features`</a>`{=html} •
`<a href="#-how-it-works">`{=html}How It Works`</a>`{=html} •
`<a href="#-tech-stack">`{=html}Tech Stack`</a>`{=html} •
`<a href="#-getting-started">`{=html}Getting Started`</a>`{=html} •
`<a href="#-project-status">`{=html}Status`</a>`{=html} •
`<a href="#-documentation">`{=html}Docs`</a>`{=html}
```{=html}
</p>
```
> \[!IMPORTANT\] **ClipMate is for public content you are allowed to
> download.**\
> It does **not** bypass DRM, login walls, private content, or
> watermarks.

------------------------------------------------------------------------

## ✨ Highlights

-   **⚡ Fast download flow** → Paste a link, choose Video/Audio, pick a
    quality, and start downloading.
-   **🧩 Real native engine** → Kotlin + Chaquopy (embedded Python) +
    `yt-dlp` + FFmpeg. No fake progress, no simulated downloads.
-   **⏯️ Pause/Resume support** → Pause active downloads, resume later,
    and recover interrupted downloads from partial temp files when
    possible.
-   **🔒 Local-first** → No account, no backend, no telemetry. Settings
    and history stay on-device (SQLite).
-   **📁 Real files** → Completed media is published to device storage
    via MediaStore (default: `Movies/ClipMate`).
-   **🎨 Polished UI** → Light/Dark/AMOLED themes (system by default),
    Inter font, fixed headers, animated tab transitions, themed
    dialogs/modals, and clear job states.

------------------------------------------------------------------------

## 🚀 Features

### 🏠 Home (Download)

-   **Paste** a public `https://` media link.
-   **Smart URL validation** before work starts:
    -   normalizes URLs
    -   strips tracking params
    -   blocks local/private hosts
    -   prevents duplicate active downloads
-   **Video / Audio mode** selector.
-   **Quality picker before download** (fetched from available formats),
    with file-size hints when available.
-   **Live job cards** with:
    -   progress indicator + percent
    -   transferred / total bytes
    -   speed / ETA (when available)
    -   clear status and error messages
-   **Controls:** Pause, Resume, Cancel, Retry.
-   **Resumable interrupted downloads:** interrupted jobs are marked
    paused and can be resumed (same job/temp files where possible).

### 📚 Saved Library

-   Local history of completed downloads.
-   Shows metadata like title, platform/source, duration, size,
    resolution, and date.
-   Actions: **Open/Play**, **Share**, **Copy source URL**, **Remove
    from history**, **Delete file**.
-   Storage totals and cleanup actions.

### ⚙️ Settings

  -----------------------------------------------------------------------
  Category                            What you can configure
  ----------------------------------- -----------------------------------
  **Appearance**                      Theme (`Light` / `Dark` / `AMOLED`
                                      / `System`), font size

  **Video**                           Preferred video quality (`Best`,
                                      `2160p`, `1440p`, `1080p`, `720p`,
                                      `480p`, `360p`), video format
                                      (`MP4` / `MKV`)

  **Audio**                           Preferred audio quality (`Best`,
                                      `320 / 192 / 128 / 64 kbps`), audio
                                      format (`M4A` / `MP3` / `Opus`)

  **Downloads**                       Simultaneous downloads (`1-3`),
                                      Wi-Fi only, subtitles, chapters,
                                      metadata embed, thumbnail embed

  **Storage**                         Save location (SAF folder picker),
                                      clear failed jobs, clear saved
                                      history

  **About / Updates**                 App version + update check, yt-dlp
                                      engine version/check,
                                      licences/third-party notices
  -----------------------------------------------------------------------

### 🔔 Notifications & System Behavior

-   Download **success/failure notifications**.
-   Foreground-service download progress notifications for active native
    downloads.
-   Android notification permission requested when needed (without
    blocking downloads).

### 🔐 Privacy & Safety

-   No accounts, no cloud sync, no analytics/telemetry.
-   Links are handled locally on-device.
-   No DRM bypass, login-wall bypass, or private-content access.
-   No watermark removal or media tampering.

------------------------------------------------------------------------

## ⚙️ How It Works

``` text
Paste / Share URL
  -> Validate + normalize URL
  -> Inspect formats (yt-dlp)
  -> Choose Video/Audio + quality
  -> DownloadManager creates/updates job (SQLite + Zustand)
  -> Native Kotlin engine downloads via Python/yt-dlp
  -> FFmpeg remux/merge when needed (-c copy)
  -> Publish to MediaStore (device gallery/storage)
  -> UI updates progress / paused / completed / failed state
```

### 🔗 Supported Links

-   Built around public media URLs supported by **yt-dlp extractors**.
-   Common platforms include **YouTube, TikTok, Facebook, Instagram, X,
    Reddit** and many more (depends on extractor/site/content
    availability).
-   The app accepts public `https://` URLs for validation; actual
    download success depends on platform restrictions
    (private/login/DRM/geo/rate limits, etc.).

------------------------------------------------------------------------

## 🛠️ Tech Stack

  -----------------------------------------------------------------------
  Layer                               Tech
  ----------------------------------- -----------------------------------
  **Mobile App**                      Expo SDK 58, React Native 0.88,
                                      TypeScript (strict)

  **Navigation**                      Expo Router (file-based tabs)

  **UI / Styling**                    NativeWind, React Native Paper,
                                      Reanimated, Lucide / Expo Vector
                                      Icons

  **State**                           Zustand

  **Local DB**                        expo-sqlite (versioned migrations)

  **Validation**                      Zod

  **Native Bridge**                   Kotlin Expo Module

  **Downloader Runtime**              Chaquopy (embedded Python) + yt-dlp

  **Media Processing**                FFmpegKit fork (LGPL), remux with
                                      `-c copy`

  **Storage / System**                Android MediaStore + SAF +
                                      Notifications / Foreground service
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 📁 Project Structure

``` text
src/
  app/                 Expo Router screens (thin composition)
  components/          UI primitives + feature components
  features/            downloader / saved / settings logic
  hooks/               reusable hooks
  stores/              Zustand stores
  lib/                 database, theme, validation, utils
  types/               shared cross-layer types

modules/
  clipmate-downloader/  Native Expo module (Kotlin + Python/yt-dlp bridge)

android/               Native Android project
docs/                  Product, architecture, decisions, testing, release docs
.agents/skills/        Repo-local agent skills
```

------------------------------------------------------------------------

## 🚀 Getting Started

### Prerequisites

  -----------------------------------------------------------------------
  Tool                    Recommended             Notes
  ----------------------- ----------------------- -----------------------
  **Node.js**             22+                     LTS recommended

  **JDK**                 17 or 21                Gradle/AGP may reject
                                                  newer JDKs (e.g. 26)

  **Android SDK**         Installed + configured  `ANDROID_HOME` / SDK
                                                  path set

  **Android NDK**         27.x                    Required for
                                                  native/tooling
                                                  compatibility

  **Android Device**      Physical ARM64 phone    USB debugging enabled
                          (Android 10 / API 29+)  (required for real
                                                  download proof)
  -----------------------------------------------------------------------

> \[!NOTE\] **Expo Go is not supported.** ClipMate includes a custom
> native module, so use a development build or release build.

### 1) Install dependencies

``` bash
npm install
```

### 2) Run on Android (development build)

``` bash
npx expo run:android
```

### 3) Quality checks

``` bash
npm run lint
npm run typecheck
npm test
```

### 4) Build Android release (native)

``` bash
cd android
./gradlew :app:assembleRelease
```

### Useful commands

``` bash
npx expo install <package>   # use for Expo-managed dependencies
npx expo-doctor
```

------------------------------------------------------------------------

## 📊 Project Status

**Current snapshot:** Core app and downloader features are implemented
in code (including pause/resume, resumable interrupted downloads, fixed
headers, and theme-aware UI polish).\
**Reality check:** Native download behavior still needs to be proven on
a physical ARM64 Android device before claiming end-to-end reliability.

  ----------------------------------------------------------------------------------------
  Phase                 Scope                                                       Status
  --------------------- ------------------------------------- ----------------------------
  **1**                 Repository, docs, agent skills                             ✅ Done

  **2**                 Native `yt-dlp` + FFmpeg proof on          ⏳ Pending device proof
                        physical ARM64 device                 

  **3**                 Expo scaffold, routing, styling,                           ✅ Done
                        theme tokens                          

  **4**                 Home / Saved / Settings UI                                 ✅ Done

  **5**                 SQLite schema, migrations, repos,                          ✅ Done
                        store wiring                          

  **6**                 Downloader integration, format            🟡 Code complete (device
                        selection, progress,                                proof pending)
                        cancel/pause/resume                   

  **7**                 Background/notifications/MediaStore       🟡 Code complete (device
                        groundwork                                          proof pending)

  **8**                 Full test matrix, profiling, recovery                   🗓️ Planned
                        hardening                             

  **9**                 Final polish, signing, APK/AAB                          🗓️ Planned
                        release                               
  ----------------------------------------------------------------------------------------

> \[!WARNING\] A download is only considered **working** when it is
> verified on a real ARM64 Android device (not emulator, not mocked).

------------------------------------------------------------------------

## 📖 Documentation

-   [Product Spec](docs/PRODUCT_SPEC.md)
-   [Architecture](docs/ARCHITECTURE.md)
-   [Tech Stack](docs/TECH_STACK.md)
-   [Android Integration](docs/ANDROID_INTEGRATION.md)
-   [Download Engine](docs/DOWNLOAD_ENGINE.md)
-   [Database Schema](docs/DATABASE_SCHEMA.md)
-   [UI/UX Guidelines](docs/UI_UX_GUIDELINES.md)
-   [Security & Privacy](docs/SECURITY_AND_PRIVACY.md)
-   [Testing](docs/TESTING.md)
-   [Build & Release](docs/BUILD_AND_RELEASE.md)
-   [Decisions (ADRs)](docs/DECISIONS.md)
-   [Agent Instructions](AGENTS.md)
-   [Engineering Rules](RULES.md)

------------------------------------------------------------------------

## 🤝 Contributing (Humans & Agents)

1.  Read [`AGENTS.md`](AGENTS.md)
2.  Read [`RULES.md`](RULES.md)
3.  Read the relevant doc in [`docs/`](docs/)
4.  Keep changes scoped, typed, and test-backed
5.  Update docs/changelog when behavior changes

------------------------------------------------------------------------

## ⚖️ Legal / Responsible Use

-   Download only content you own or have permission to download.
-   Respect creators' rights and platform terms of service.
-   ClipMate does **not** provide DRM circumvention or private-content
    bypass features.

------------------------------------------------------------------------

## 📄 License

No project license has been finalized yet (see
[`docs/DECISIONS.md`](docs/DECISIONS.md), ADR-010).\
Third-party components (including `yt-dlp`, FFmpegKit fork, and
dependencies) keep their own licenses.

See: - [`docs/ANDROID_INTEGRATION.md`](docs/ANDROID_INTEGRATION.md) -
[`licences/THIRD_PARTY_NOTICES.md`](licences/THIRD_PARTY_NOTICES.md) -
In-app **Settings \> About \> Licences**
