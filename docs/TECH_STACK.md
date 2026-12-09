# Tech Stack

**Status:** baseline fixed in Phase 1. Versions are re-verified at scaffold time (Phase 3) and on
every upgrade; `npx expo install` decides exact versions for Expo-managed packages.

---

## 1. Verified facts (checked 2026-12-09)

| Fact | Source | Consequence |
|---|---|---|
| Expo SDK 58 is current (`expo@58.1.2`, 2026-12-08); SDK 58 shipped 2026-10-15 | expo.dev/sdk, GitHub releases | Scaffold on SDK 58 |
| yt-dlp requires **Python ≥ 3.11**; 3.10 support removed 2026-10-26 | yt-dlp releases / PyPI (`requires: >=3.11`) | Choose Python 3.11+ in Chaquopy |
| Chaquopy **17.2** supports Python **3.10–3.15**, AGP **7.3–9.5**, minSdk **24** | chaquo.com version summary | Chaquopy 17.2 + Python 3.11+ satisfies yt-dlp |
| Original `arthenica/ffmpeg-kit` is **retired**; prebuilt binaries withdrawn (6.0 gone Apr 2025) | arthenica announcement | Use a maintained fork, LGPL build, document licence |
| Community forks publish Android AARs (e.g. `io.github.maitrungduc1410:ffmpeg-kit-*`) | fork READMEs | Candidate; must be verified on device in Phase 2 |
| This machine has **JDK 26** only | `Get-Command java` | Gradle/AGP reject it → install JDK 17/21 and pin it |
| Android SDK platform 36, NDK 27.1.12297006 present | SDK directory | Target API 36 |

**These are the version-sensitive claims.** Anything else in this document that is not marked
verified is a plan, not a measurement.

## 2. Application dependencies

Install with `npx expo install <pkg>` for Expo-managed packages.

| Package | Purpose | Notes |
|---|---|---|
| `expo` (SDK 58) | runtime, native module host, dev client | New Architecture |
| `react`, `react-native` | UI runtime | versions come from `expo install` |
| `typescript` | language | `strict: true` |
| `expo-router` | file-based navigation, three tabs | typed routes enabled |
| `nativewind` + `tailwindcss` | styling | follows current official install guide |
| `react-native-reusables` components | accessible native primitives (copied in, not a black box) | generated into `src/components/ui/**` |
| `lucide-react-native` | icon set | includes `react-native-svg` |
| `zustand` | app/UI state | not a persistence layer |
| `expo-sqlite` | database | migrations via `user_version` |
| `zod` | boundary validation | URLs, settings, native payloads |
| `expo-clipboard` | explicit paste action | no background reads |
| `expo-file-system` | app-private temp files | MediaStore handles publication |
| `expo-sharing`, `expo-intent-launcher` | share / open-with | content URIs |
| `expo-notifications` | download notifications | channel + actions; permission on first intent |
| `expo-video` | in-app playback | optional if system intent is enough |
| `expo-haptics` | sparing feedback | respects reduced motion |
| `react-native-safe-area-context`, `react-native-screens`, `react-native-gesture-handler` | framework peers | from `expo install` |
| `expo-dev-client` | development/release builds | Expo Go is unsupported |

Deliberately **not** used: a UI kit that ships its own navigation, a second state library, an HTTP
client for the downloader (yt-dlp owns networking), any analytics or crash-reporter.

## 3. Native side

| Component | Choice | Notes |
|---|---|---|
| Native bridge | **Expo Modules API** (Kotlin) | typed `AsyncFunction`/`Events` |
| Python runtime | **Chaquopy 17.2**, Python 3.11+ | pip-installable wheels only; no arbitrary native wheels |
| Extractor | **yt-dlp** (pinned version, updated deliberately) | version shown in Settings → About |
| Media merge | **FFmpegKit fork**, LGPL variant | `-c copy` remux only; FFprobe for inspection |
| Publication | **MediaStore** (`Movies/Grabber/`) | no `MANAGE_EXTERNAL_STORAGE` |
| Background | JobScheduler user-initiated transfer (14+) / foreground service + WorkManager (≤13) | vetoed by device tests in Phase 7 |

Python packaging detail (planned): vendor yt-dlp plus its pure-Python dependencies into
`android/app/src/main/python/` or a Chaquopy `pip` block pinned by hash, and verify the import graph
offline — the device may have no network at first launch.

## 4. Build toolchain

| Tool | Required | Why |
|---|---|---|
| JDK | 17 or 21 (Temurin) | AGP/Gradle support window; JDK 26 is rejected |
| Android Gradle Plugin | within Chaquopy 17.2's 7.3–9.5 window | pinned by Expo SDK 58 template; verify on scaffold |
| compileSdk / targetSdk | 36 | current SDK installed |
| minSdk | 24 (Chaquopy floor) — likely raised to 26+ once background APIs are settled | ADR-008 |
| NDK | 27.x | FFmpeg AARs and 16 KB page alignment |
| Node | 22 LTS+ | Metro, Expo CLI |

`gradle.properties` will pin the toolchain (`org.gradle.java.home`) so the machine default cannot
break builds.

## 5. Testing tools

| Layer | Tool | Notes |
|---|---|---|
| Unit / pure logic | Jest (`jest-expo` preset) | format selector, URL schemas, errors |
| Components | `@testing-library/react-native` | render + a11y queries, no snapshots as primary assertion |
| Native/instrumented | AndroidX Test + JUnit on the Kotlin module | runtime init, yt-dlp import, FFmpeg session |
| End-to-end | Maestro (or Detox if flakiness demands) | tab navigation, download start, theme switch |
| Static | ESLint (`eslint-config-expo`), `tsc --noEmit`, `detekt`/`ktlint` for Kotlin | quality gates in CI |

Final tool choice is confirmed at Phase 3/8; the requirement is that each layer has a real assertion
path, not a placeholder script.

## 6. Version policy

1. `package-lock.json` is committed. `npm ci` in CI.
2. Expo packages move only via `npx expo install` and `npx expo-doctor` clean output.
3. yt-dlp is pinned; upgrades are their own commit, with extraction smoke tests on both platforms.
4. Native AARs are pinned by exact version; no dynamic versions.
5. SDK upgrades are a dedicated branch (`chore/expo-sdk-59`), passing lint, tests and a device run
   before merge — per `expo-upgrade` skill guidance.

## 7. Rejected alternatives

| Alternative | Why rejected |
|---|---|
| Remote backend running yt-dlp | Privacy and operational cost; would transmit user URLs. Only a documented fallback (ADR-009). |
| Pure-JS extractor (scraping TikTok/Facebook in JS) | Fragile, breaks constantly, no format merging, reimplements yt-dlp badly. |
| yt-dlp **binary** run as a subprocess | No Android build of the standalone binary that is supported; aarch64 builds are not an official target. |
| `ffmpeg-kit-react-native` (original) | Retired, artifacts removed from registries. |
| Termux-style bundled environment | Not distributable as a normal app; poor UX. |
| Storing videos as BLOBs in SQLite | Wrong tool: memory pressure, slow queries, duplicated bytes. |
