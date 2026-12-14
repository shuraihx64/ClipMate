# Architecture Decision Records

One record per non-obvious decision. Format: **Context → Decision → Alternatives → Consequences →
Status**. Status is `Proposed`, `Accepted`, `Superseded by ADR-xxx`, or `Rejected`.

Numbers are permanent; a changed decision becomes a new ADR that supersedes the old one.

---

## ADR-001 — Run yt-dlp as embedded Python via Chaquopy

**Status:** Accepted (to be validated on hardware in Phase 2)

**Context.** The product requires the official yt-dlp extractors on Android. yt-dlp is Python;
there is no officially supported standalone Android/aarch64 binary. yt-dlp's current release
requires **Python ≥ 3.11** (3.10 support removed October 2026). Chaquopy **17.2** supports Python
3.10–3.15, AGP 7.3–9.5 and minSdk 24, which covers both yt-dlp's floor and the Expo SDK 58 Gradle
toolchain.

**Decision.** Embed a CPython runtime with Chaquopy inside the app, pip-install a **pinned** yt-dlp,
and call it from Kotlin through a small named-function bridge.

**Alternatives.**

| Alternative | Why not chosen |
|---|---|
| Pure JS extraction | Reimplements yt-dlp badly, breaks constantly, no merging |
| `yt-dlp` binary subprocess | No supported Android build; packaging and exec permissions are fragile |
| Remote server doing the download | Ships user URLs to a third party; hosting cost and failure modes (ADR-009) |
| Termux-style environment | Not distributable as a normal consumer app |

**Consequences.** Package size and cold-start cost; Python must be shipped per ABI; extractor
updates require an app release. Accepted because it is the only path that keeps the official
extractors and local-first privacy simultaneously.

---

## ADR-002 — FFmpeg via a maintained FFmpegKit fork, stream copy only

**Status:** Accepted; artifact chosen — `ffmpeg-kit-min:9.0.2` (LGPL) from `io.github.maitrungduc1410`

**Context.** Separate audio and video streams must be merged. The original
`arthenica/ffmpeg-kit` is retired and its prebuilt artifacts were withdrawn from the registries.
Several community forks republish Android AARs under LGPL.

**Decision.** Use a maintained FFmpegKit fork published to Maven Central, LGPL variant, pinned to an
exact version: `io.github.maitrungduc1410:ffmpeg-kit-min:9.0.2`. Only `-c copy` remuxing. No
re-encoding; when MP4 cannot hold the copied streams the remux falls back to MKV.

**Alternatives.** FFmpegKitNext (source-only — would require owning a toolchain and release
cadence); a custom minimal FFmpeg build; no merging at all (loses 1080p-on-TikTok class results).

**Consequences.** Native payload per ABI; LGPL attribution obligations and an in-app licences screen;
a dependency on a small community project - mitigated by pinning and by keeping single-file
downloads functional if merging is unavailable. The `min` AAR has no `x86_64` libraries, so emulator
builds report FFmpeg as unavailable and refuse split-stream merges rather than faking them.

---

## ADR-003 — Expo SDK 58 as the application baseline

**Status:** Accepted

**Context.** Expo SDK 58 is the current line (shipped 2026-10-15; `expo@58.1.2` on 2026-12-08) and
pairs with the current React Native and Expo Router releases.

**Decision.** Scaffold on SDK 58 with Expo Router, NativeWind and React Native Reusables. Upgrade
only through a dedicated branch and the `expo-upgrade` skill.

**Consequences.** New Architecture is the default, so native modules must support it (the Expo
Modules API does). Starting on the newest line avoids an immediate migration.

---

## ADR-004 — Commit the native `android/` project

**Status:** Accepted

**Context.** The app needs Chaquopy configuration, pip pinning, FFmpeg AARs, foreground services,
MediaStore code and ProGuard rules. Expo's default is continuous native generation (CNG) from
config plugins.

**Decision.** Run `expo prebuild` once and **commit `android/`**. Keep `app.json` authoritative for
identity fields and re-run prebuild deliberately on SDK upgrades, reviewing the diff.

**Alternatives.** CNG with hand-written config plugins — cleaner in theory, but authoring plugins
for Chaquopy pip blocks, ABI filters and manifest services is significant work, harder to debug, and
would be the riskiest part of the build.

**Consequences.** SDK upgrades require a careful native merge; in exchange the build is
reproducible and debuggable in Android Studio. Documented in `AGENTS.md` and `BUILD_AND_RELEASE.md`.

---

## ADR-005 — Publish downloads through MediaStore to `Movies/ClipMate/`

**Status:** Accepted

**Context.** Users must be able to use the files outside the app. Broad storage permissions are
unnecessary and hostile; scoped storage is mandatory on modern Android.

**Decision.** Write to app-private temp, then insert into `MediaStore.Video` with
`RELATIVE_PATH = Movies/ClipMate`, `IS_PENDING = 1`, stream the bytes, clear the flag, read back size
and MIME, and persist the content URI.

**Consequences.** No storage permissions; correct MIME types matter; MediaStore may rename on
collision and the app must capture the assigned name; deleting a file goes through MediaStore so the
user's gallery stays consistent.

---

## ADR-006 — Background execution chosen per Android version

**Status:** Proposed (validated in Phase 7)

**Context.** Downloads must survive navigation and backgrounding. JS timers do not. Android 14
introduced user-initiated data transfer jobs; Android 15 limits `dataSync` foreground-service
runtime; Android 16 adds job quotas.

**Decision.** Android 14+: JobScheduler user-initiated data transfer job. Android ≤13: foreground
service (`dataSync`) with WorkManager fallback. Android 15+: hand long transfers to the job
scheduler rather than extending the FGS window. Notification posted natively with cancel/open
actions.

**Alternatives.** A single always-on FGS (violates newer limits); WorkManager only (quota-bound on
16+); keeping work alive with a hidden service (prohibited).

**Consequences.** Version-dependent code paths that must each be tested on hardware; jobs must be
resumable and reconcile after process death.

---

## ADR-007 — Ship `arm64-v8a` first

**Status:** Proposed (measured in Phase 2)

**Context.** Chaquopy plus FFmpeg is the dominant size cost, and it multiplies per ABI. Practically
every Android device capable of comfortable video handling is 64-bit.

**Decision.** Ship `arm64-v8a` only until measurements are available; revisit with recorded APK
sizes. Any expansion to `armeabi-v7a` requires a new ADR with the size delta.

**Consequences.** Slightly smaller addressable device set; meaningfully smaller download. Verified
against a physical device during the POC.

---

## ADR-008 — minSdk 24 floor, revisit later

**Status:** Superseded by ADR-014

**Context.** Chaquopy 17.2 supports minSdk 24. Background execution and MediaStore behave
differently across 24–36, and each version branch is test surface.

**Decision.** Start at 24 to match the runtime floor; raise to 26 or higher if the background
implementation or FFmpeg artifacts make lower APIs untestable. Final value recorded here at Phase 7.

**Consequences.** Wider device support versus more compatibility branches. The decision is recorded
with evidence, not chosen by convenience.

---

## ADR-009 — No remote downloader backend

**Status:** Accepted (fallback documented)

**Context.** A server-side yt-dlp would simplify packaging and keep the engine always current, at the
cost of routing user URLs (and possibly media) through infrastructure we operate.

**Decision.** Not for 1.0. If embedded Python proves unworkable in Phase 2, a backend may be
reconsidered **only** with: explicit opt-in per download, no logging of URLs, deletion of media after
transfer, authenticated transport, published retention policy, and a cost/hosting plan — recorded as
a superseding ADR.

**Consequences.** Larger APK and slower extractor updates in exchange for privacy and zero operating
cost. Users are never silently routed off-device.

---

## ADR-010 - Project licence

**Status:** Accepted

**Context.** The README references open-source licences; the About screen must show them. The
project owner has not chosen a licence for the application code.

**Decision.** ClipMate is licensed under **GPL-3.0-or-later**. The full licence text is stored in
`LICENSE` and referenced by `package.json`, `website/package.json`, and the README.

Third-party components keep their own licences (PSF, MIT, LGPL, Unlicense, ISC, etc.) and are listed
in `docs/ANDROID_INTEGRATION.md` §11 and in-app under Settings > About > Licences.

**Consequences.** Source distributions and modified releases must comply with GPL-3.0-or-later terms.
Third-party notices remain required and must stay in sync with bundled dependencies.

---

## ADR-011 — Git-flow-lite with phase branches

**Status:** Accepted

**Context.** Work proceeds in nine phases, each producing a verifiable increment, and the engine POC
may fail and force redesign. History must show what was intentional and when a milestone was proven.

**Decision.** `main` holds tagged, releasable milestones only. `develop` integrates. Work happens on
`feat/`, `fix/`, `chore/`, `docs/`, `test/` branches merged with `--no-ff`. Conventional Commits with
scopes. Phase milestones are tagged `vX.Y.Z` on `main`.

**Alternatives.** Trunk-based with short-lived branches (less separation between integration and
releasable); squash merges (loses intra-branch commit detail, which matters when documenting why an
approach changed).

**Consequences.** Slightly more ceremony per phase; in exchange the POC's outcome, the redesigns it
forces, and each verified milestone are visible in history.

---

## ADR-012 — Build the app shell before the native engine POC

**Status:** Accepted (temporary sequencing; Phase 2 still gates the downloader)

**Context.** The plan proved the Chaquopy/yt-dlp engine on hardware before building the interface.
No ARM64 device is attached to the development machine, so Phase 2 cannot produce evidence. The
engine remains the highest-risk item; the UI does not depend on it.

**Decision.** Build Phase 3 (scaffold, tokens, routing) and the static parts of Phase 4 (three tabs,
theme switching, settings surface, validation and format-selection logic) while the device is
unavailable. The Download button is disabled and Home shows an explicit "not available yet" notice
driven by the native module's absence. Nothing simulates progress or completion.

**Alternatives.** Wait idle for hardware; build a mock engine (rejected — violates the first
non-negotiable); start Phase 5 persistence against guessed native payloads (rejected — the payload
shape is unverified).

**Consequences.** Real UI and pure logic are testable today; the native module still has to be
proven on device before any downloader feature is considered done. The engine is dropped into a
finished shell, which is less rework than building the UI around an unproven API.

**Validation.** Phase 2 checklist in `docs/ANDROID_INTEGRATION.md` §9 must pass on a physical
ARM64 device; the Home notice disappears only when `probe()` returns versions.

---

## ADR-013 — In-repo primitives in the React Native Reusables style

**Status:** Accepted

**Context.** The stack calls for React Native Reusables primitives rather than web shadcn/ui. The
Reusables CLI generates components into the project and expects its own semantic token names
(`bg-background`, `text-foreground`, …) plus `@rn-primitives/*` packages. This app already defines a
deliberate palette (Light/Dark/AMOLED) with different names (`bg`, `surface`, `fg`, …) and a runtime
theme switch that AMOLED needs as a first-class mode.

**Decision.** Write the primitives in `src/components/ui/**` in the Reusables/shadcn shape — same
composition API (`className`, `cva` variants, `cn()` merge), plain React Native components, no web
dependencies — against this app's tokens. Generated Reusables components can replace individual
files later without changing call sites, because the API surface is the same.

**Alternatives.** Run the CLI and rename every token to shadcn defaults (loses the explicit AMOLED
palette and forces a second theme system); use `@rn-primitives/*` for text/button/card (adds
dependencies that only help for dialogs, selects and menus, which arrive with the library screens).

**Consequences.** No black-box component layer and no duplicate token system; the trade-off is that
upstream Reusables fixes are not inherited automatically. Revisit when sheets, dialogs and selects
land in Phase 4/6: those should come from `@rn-primitives/*` rather than being hand-written.

---

## ADR-014 — minSdk 29

**Status:** Accepted

**Context.** ADR-008 started at the Chaquopy floor of 24. MediaStore publication changes the
calculation: `RELATIVE_PATH` and permission-free inserts exist only from API 29. On API 24–28 the
same feature requires `WRITE_EXTERNAL_STORAGE`, which contradicts the product's no-storage-permission
promise and adds a runtime permission flow plus a second publication code path. API 29 (Android 10,
2019) is seven years old at the time of writing.

**Decision.** Set `android.minSdkVersion=29` in `android/gradle.properties`, remove
`READ/WRITE_EXTERNAL_STORAGE` from the merged manifest, and support 29–37 only.

**Alternatives.** Keep 24 and request `WRITE_EXTERNAL_STORAGE` on ≤28 (two publication paths, a
permission users should not have to grant); keep 24 and refuse publication on ≤28 (silently broken
downloads on supported devices).

**Consequences.** One MediaStore path, no storage permission at all, and fewer background-API
branches. Devices on Android 7–9 cannot install the app; the store listing states Android 10+.
Device matrix starts at API 29.

---

## ADR-015 - One local Expo module owns Python, FFmpeg and MediaStore

**Status:** Accepted

**Context.** Chaquopy may be applied to only one module per app. The engine also needs a single owner
for the interpreter, the worker pool, job cancellation and the MediaStore calls, and the JS side
needs one typed, optional boundary. Putting the plugin in `android/app` would couple the app shell to
Python and make the engine harder to remove or reason about.

**Decision.** Create `modules/clipmate-downloader`, a local Expo module discovered by autolinking.
It applies Chaquopy 17.2 (Python 3.14, pip-pinned `yt-dlp`), depends on
`ffmpeg-kit-min:9.0.2`, and implements `ClipMateDownloader` with `probe`, `extract`, `start`,
`cancel`, `getJob`, `deleteVideo` plus `onProgress`/`onFinished` events. Python returns JSON strings
only; Kotlin parses them, and TypeScript validates every payload with strict Zod schemas. ABIs are
`arm64-v8a` and `x86_64`.

**Alternatives.** Chaquopy in `android/app` (couples the shell, only one module can own the plugin
anyway); one module per concern (Chaquopy still forces a single Python module, so two modules would
share a process-level runtime anyway); no native module until hardware is available (leaves the JS
layer untestable and blocks the shell).

**Consequences.** The engine is a drop-in module: if `requireOptionalNativeModule` returns `null`,
the app says so and every download path returns `ENGINE_UNAVAILABLE`. On the `x86_64` emulator the
Python path can be exercised, but FFmpeg merges cannot; ARM64 hardware remains the only valid proof.
Native builds still need a working NDK/CMake toolchain and are currently blocked on Windows long
paths (documented in `docs/BUILD_AND_RELEASE.md`).

---

## ADR-016 - Anchor NativeWind's stylesheet paths to the real project root

**Status:** Accepted

**Context.** NativeWind compiles `src/global.css` into
`node_modules/react-native-css-interop/.cache/<platform>.js` and swaps the stylesheet import for that
generated module. The swap happens in two places that both compare strings derived from
`process.cwd()`:

- the Metro resolver, which matches the stylesheet *entry* against the resolved module path;
- the transform worker, which matches the generated file's directory against
  `cssInterop_outputDirectory`.

Metro, however, resolves every module through its **real** path. When the repository is opened
through a Windows junction or a symlinked drive (`D:\p` -> `D:\Grabber`), `process.cwd()` keeps the
alias while the resolved paths use the target, nothing matches, and the compiled stylesheet is never
included in a production bundle. The failure is silent: the app boots, `className` styles are
no-ops, `flex-1` collapses to zero height, and the result is a blank screen with live JS. Debug
builds hid it because the dev server injects the stylesheet through its own in-memory path.

**Decision.** `metro.config.js` resolves the real project root once
(`fs.realpathSync.native(__dirname)`), passes the real path as NativeWind's stylesheet entry, and
pins `transformer.cssInterop_outputDirectory` to the cache directory expressed *relative to that
real root*, which is how Metro reports module paths.

**Alternatives.** Build only from the canonical path (works, but silently breaks again the moment
anyone uses a junction or symlinked clone, and it is not enforceable from `package.json`); drop
NativeWind for `StyleSheet` (large rewrite with no product benefit); patch
`react-native-css-interop` via `patch-package` (adds a dependency and is lost on upgrade).

**Consequences.** Release builds behave identically whether the project is opened at `D:\Grabber`
or through a junction, and the same configuration remains correct on macOS/Linux where no alias
exists. The risk is coupling to the `cssInterop_outputDirectory` option name; it is asserted by the
release build itself, because a regression removes every utility class and is immediately visible.

**Validation.** `npx expo export:embed --platform android --dev false` must produce a bundle that
contains the compiled stylesheet marker `$compiled`. Verified for both entry paths on
Windows with the junction, and the resulting APK renders the Home screen on the `x86_64` emulator.

---

## ADR template

```markdown
## ADR-0NN — Title

**Status:** Proposed | Accepted | Superseded by ADR-0NN | Rejected

**Context.** What forced a decision, with sources and constraints.

**Decision.** What we will do, concretely.

**Alternatives.** Each considered option and why it lost.

**Consequences.** Costs, obligations, follow-up work, what becomes harder.

**Validation.** How and when this is proven (device, measurement, test).
```
