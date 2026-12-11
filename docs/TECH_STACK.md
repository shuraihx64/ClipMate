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
| This machine had **JDK 26** only | `Get-Command java` | Gradle/AGP reject it → JDK 21 installed at `%LOCALAPPDATA%\jdks\jdk21` and pinned |
| Android SDK platform 36, NDK 27.1.12297006 present | SDK directory | Gradle also installs build-tools/platform 37 for the SDK 58 template |

**These are the version-sensitive claims.** Anything else in this document that is not marked
verified is a plan, not a measurement.

### 1.1 Resolved at scaffold (2026-12-09)

Installed and locked in `package-lock.json`:

| Package | Version |
|---|---|
| `expo` | 58.1.2 |
| `react` / `react-native` | 19.3.0 / 0.88.2 |

> `react-native` is pinned to 0.88.2 and excluded from `expo install --check` (`expo.install.exclude`):
> 0.88.2 is what the SDK 58 template scaffolded, the patch delta is irrelevant, and Expo's check
> expects 0.88.1. Switching cost (a 288 MB AAR re-download over a flaky link) outweighed the value.
> `react-dom` is overridden to 19.3.0 to satisfy React 19.3.0 peers on web tooling.
| `expo-router` | 58.0.35 |
| `nativewind` / `tailwindcss` | 4.2.7 / 3.4.19 |
| `lucide-react-native` / `react-native-svg` | 1.89.0 / 15.16.0 |
| `zustand` / `zod` | 5.1.0 / 4.6.7 |
| `expo-sqlite` | 58.0.18 |
| `expo-clipboard` / `expo-file-system` / `expo-sharing` | 58.0.4 / 58.0.17 / 58.0.24 |
| `expo-notifications` / `expo-haptics` / `expo-intent-launcher` | 58.1.11 / 58.0.8 / 58.0.3 |
| `expo-dev-client` | 58.0.22 |
| `typescript` | 6.0.3 |
| `jest` / `jest-expo` | 30.5.2 / 58.0.16 |
| `eslint` / `eslint-config-expo` | 9.39.5 / 58.0.4 |
| Gradle wrapper | 9.4.1 |
| JDK used for builds | Temurin 21.0.13.1 |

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
| Python runtime | **Chaquopy 17.2**, Python 3.14 | pip-installable wheels only; no arbitrary native wheels |
| Extractor | **yt-dlp 2026.12.6**, pinned in the module's `pip` block | version shown in Settings |
| Media merge | **ffmpeg-kit-min 9.0.2** (LGPL fork) | `-c copy` remux only; `MediaMetadataRetriever` for inspection |
| Publication | **MediaStore** (`Movies/ClipMate/`) | no `MANAGE_EXTERNAL_STORAGE` |
| Background | JobScheduler user-initiated transfer (14+) / foreground service + WorkManager (≤13) | not implemented yet; device tests in Phase 7 |

Python packaging detail: the local module `modules/clipmate-downloader` owns a pinned Chaquopy `pip`
block (`yt-dlp==2026.12.6`); the interpreter and packages are assembled at build time and bundled in
the APK, so importing yt-dlp at launch needs no network.

## 4. Build toolchain

| Tool | Required | Why |
|---|---|---|
| JDK | 17 or 21 (Temurin) | AGP/Gradle support window; JDK 26 is rejected |
| Android Gradle Plugin | within Chaquopy 17.2's 7.3–9.5 window | pinned by Expo SDK 58 template; verify on scaffold |
| compileSdk / targetSdk | 36 | current SDK installed |
| minSdk | 29 — MediaStore is permission-free from API 29 (ADR-014) |
| NDK | 27.x | FFmpeg AARs and 16 KB page alignment |
| Node | 22 LTS+ | Metro, Expo CLI |

The JDK is pinned in the **user-level** `~/.gradle/gradle.properties`
(`org.gradle.java.home=C:/Users/<user>/AppData/Local/jdks/jdk21/jdk-21.0.13.1+2`), not in the
repository. A committed absolute path would only work on one machine; the user-level file keeps the
build reproducible here and harmless everywhere else.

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
