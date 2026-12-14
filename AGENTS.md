# AGENTS.md

Instructions for every AI coding agent (and human contributor) working on **ClipMate**.
Read this file, then `RULES.md`, then the task-relevant document in `docs/`, before changing code.
`RULES.md` holds the enforceable engineering rules; this file holds orientation, structure and commands.

---

## 1. What ClipMate is

An Android application that downloads videos from **public Facebook and TikTok URLs** using the
official [yt-dlp](https://github.com/yt-dlp/yt-dlp) extractors.

The product promise is one gesture: paste a link, tap Download, get the video in the library.
There is **no quality picker, no format screen and no confirmation dialog** on Home. The quality
ceiling, container and post-processing all come from persisted Settings.

Local-first: no account, no backend, no telemetry. URLs never leave the device.

### Hard non-negotiables

1. **Never simulate a download.** No mock progress, no placeholder files, no stub completing a job.
   If the native engine does not work, the feature is not done.
2. **Prove the downloader on a physical ARM64 device** before building the app around it.
   A desktop Python test is not evidence of Android capability.
3. **No DRM, login-wall or private-content bypass.** Public content only.
4. **No watermark removal.** Save the clean original when the extractor provides one; otherwise
   save what is offered.
5. **Do not silently swap the stack.** Every deviation needs an ADR in `docs/DECISIONS.md`.

---

## 2. Technology stack

Versions are the baseline chosen in Phase 1 and must be re-verified when scaffolding
(`npx create-expo-app`, `npx expo install`). See `docs/TECH_STACK.md` for rationale.

| Layer | Choice |
|---|---|
| Runtime / SDK | Expo SDK 58 (React Native, New Architecture) |
| Language | TypeScript, `strict: true` |
| Navigation | Expo Router (file-based, three tabs) |
| Styling | NativeWind |
| Components | React Native Reusables (shadcn-inspired, native primitives) |
| Icons | lucide-react-native |
| State | Zustand — app/UI state only, never a database replacement |
| Persistence | expo-sqlite with versioned migrations |
| Validation | Zod at every external boundary |
| Media/FS | expo-file-system + Android MediaStore + content URIs |
| Download engine | yt-dlp (embedded Python) |
| Native bridge | Kotlin + Expo Modules API |
| Python runtime | Chaquopy 17.2 — Python 3.11–3.15, AGP 7.3–9.5, minSdk 24 |
| FFmpeg | Maintained FFmpegKit fork (LGPL), remux with `-c copy` only |
| Testing | See `docs/TESTING.md` |

**Verified constraints** (checked in Phase 1, re-check at upgrade time):

- yt-dlp requires **Python ≥ 3.11**; Python 3.10 support was removed in the 2026.10.26 release.
- Chaquopy 17.2 is the current line and supports AGP 7.3–9.5.
- The original `arthenica/ffmpeg-kit` is retired and its prebuilt binaries were withdrawn.
  Only community forks publish Android artifacts.
- Gradle/AGP rejects JDK 26. Build with **JDK 17 or 21**.

---

## 3. Project structure

Feature-based. Screens compose; features decide; native code stays behind typed interfaces.

```text
src/
  app/                  Expo Router routes only (thin: layout + screen composition)
    _layout.tsx
    (tabs)/_layout.tsx  index.tsx  saved.tsx  settings.tsx
  components/
    ui/                 design-system primitives (Button, Card, Sheet, ...)
    layout/  navigation/  home/  downloads/  saved/  settings/  shared/
  features/
    downloader/         types, service, manager, format-selector, platform-detector, repository
    saved/  settings/
  hooks/                reusable hooks
  stores/               Zustand stores (settings mirror, UI state, live progress)
  lib/
    database/           index.ts, schema.ts, migrations/, repositories
    theme/              tokens, palettes, provider
    validation/         Zod schemas
    utils/
  types/
modules/
  clipmate-downloader/   Kotlin Expo module: Chaquopy runtime, yt-dlp bridge, FFmpeg, MediaStore
android/                committed native project
docs/                   architecture and decisions
.agents/skills/clipmate-project/   project-specific agent skill
```

Rules of placement:

- Route files stay under ~80 lines: read params, call a hook, render components.
- No SQL outside `src/lib/database/**`. No `expo-sqlite` import anywhere else.
- No direct `NativeModules`/module import outside `src/features/downloader/**`.
- No business logic inside `components/**`.

---

## 4. Required skills

Skills are installed in this repository and must be read before the matching work.
Run `npx skills@latest add <repo> --skill <name>` and read the actual `SKILL.md` — do not infer
behaviour from the name.

| Skill | Load it when |
|---|---|
| `expo-overview` | starting any Expo task; it routes to the rest |
| `expo-project-structure` | creating or reorganising directories |
| `expo-router` | routes, tabs, deep links, back handling |
| `expo-design-system` | theme tokens, palettes, shared primitives |
| `expo-native-ui` / `expo-ui` | Android-native controls and conventions |
| `expo-animation` | transitions, gestures, reduced motion |
| `expo-module` | writing the Kotlin Expo module |
| `expo-dev-client` | development and release builds |
| `expo-data-fetching` | async state, retries, error surfaces |
| `expo-examples` | looking for an official integration pattern |
| `expo-upgrade` | bumping SDK or a dependency |
| `react-native-skills` (vercel-labs) | lists, rendering, state, performance |
| `expo-sqlite` skill | schema, migrations, queries |
| `clipmate-project` (local) | always — project-specific architecture and downloader rules |

The local skill lives at `.agents/skills/clipmate-project/SKILL.md` with references for
architecture, downloader and Android integration. Keep it short and pointing at `docs/`.

---

## 5. Commands

The application is scaffolded: the Expo project, native `android/` directory, test tooling and the
`modules/clipmate-downloader` engine module exist. The module has not been compiled or proven on a
device, so download features remain gated by Phase 2's hardware checklist.

```bash
# Quality gates
npm run lint              # eslint
npm run typecheck         # tsc --noEmit, strict
npm test                  # jest / unit + component
npm run test:android      # android instrumentation / detekt (added with the native module)

# Development build (the only supported way to run the app)
npx expo run:android
npx expo run:android --variant release

# Native build only
cd android && ./gradlew :app:assembleRelease

# Database / dependency maintenance
npx expo install <pkg>    # never npm install for Expo-managed packages
npx expo-doctor
```

A change is not finished until `lint`, `typecheck` and the relevant tests pass, and the affected
flow has been exercised on a real device.

---

## 6. Architecture conventions

- **Discriminated unions for job state.** `status` drives the card UI; no parallel booleans.
- **Typed native boundary.** The Kotlin module returns Zod-parseable JSON; the TypeScript wrapper
  validates it. Extra or missing fields are a bug, not something to shrug at.
- **Events over polling.** Native progress arrives as typed events; the DB is updated at a
  throttled cadence, not per byte.
- **One owner per fact.** SQLite owns settings and job history; Zustand holds live mirrors and
  ephemeral UI state; the file system owns bytes. Never let two of them disagree silently.
- **Recovery is designed, not hoped for.** On cold start reconcile jobs against real files and
  worker state before showing anything as active.
- **Fail with codes.** Structured error codes mapped to user copy at the UI edge; diagnostics to
  dev logs only, never URLs/cookies/tokens/stack traces in user-facing text.

---

## 7. Testing expectations

- URL validation: every supported shape, malformed input, unsupported domains, duplicates.
- Format selection: each ceiling 2160→360, combined vs split streams, missing audio, container
  compatibility, no-format-below-ceiling.
- Download engine: success, offline, rate limit, deleted/private/unsupported video, FFmpeg
  failure, disk full, cancel, retry, resume, duplicate prevention.
- Database: migrations, persistence, concurrent writes, interrupted transaction, externally
  deleted file.
- UI: three tabs, download start, empty/loading/failure states, saved actions, theme switch,
  persistence, back handling, small screens, large font scale.
- Real devices: ARM64, API 33-or-lower, 34, 35, 36+; debug and release.

Only use content you are allowed to download. No scraping of private or third-party material
for tests.

---

## 8. Documentation upkeep

Update the matching document in the **same commit** as the code that changes the behaviour:

| Change | Document |
|---|---|
| Architecture, layers, module boundaries | `docs/ARCHITECTURE.md` |
| Dependency or SDK version | `docs/TECH_STACK.md` |
| Native module, Chaquopy, FFmpeg, MediaStore | `docs/ANDROID_INTEGRATION.md` |
| Extraction, formats, progress, cancellation | `docs/DOWNLOAD_ENGINE.md` |
| Tables, columns, indexes, migrations | `docs/DATABASE_SCHEMA.md` |
| Colours, spacing, components, a11y | `docs/UI_UX_GUIDELINES.md` |
| Permissions, logging, data handling | `docs/SECURITY_AND_PRIVACY.md` |
| Tests, devices, fixtures | `docs/TESTING.md` |
| Build steps, signing, release | `docs/BUILD_AND_RELEASE.md` |
| Any non-obvious trade-off | `docs/DECISIONS.md` (new ADR) |
| User-visible change | `CHANGELOG.md` under `Unreleased` |

---

## 9. Git

Conventional Commits, atomic commits, `--no-ff` merges into `develop`, phase milestones tagged on
`main`. Full rules in `RULES.md` §12. Never commit build output, keystores or `.env` files.

---

## 10. Links

- Specification: `docs/PRODUCT_SPEC.md`
- Architecture: `docs/ARCHITECTURE.md` · Decisions: `docs/DECISIONS.md`
- yt-dlp: https://github.com/yt-dlp/yt-dlp
- Chaquopy: https://chaquo.com/chaquopy/doc/current/
- Expo: https://docs.expo.dev/ · Expo skills: https://docs.expo.dev/skills/
- NativeWind: https://www.nativewind.dev/ · RN Reusables: https://reactnativereusables.com/
- Android background work: https://developer.android.com/develop/background-work
- Android storage / MediaStore: https://developer.android.com/training/data-storage/shared/media
