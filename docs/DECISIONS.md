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

**Status:** Accepted (fork/variant chosen in Phase 2)

**Context.** Separate audio and video streams must be merged. The original
`arthenica/ffmpeg-kit` is retired and its prebuilt artifacts were withdrawn from the registries.
Several community forks republish Android AARs under LGPL.

**Decision.** Use a maintained FFmpegKit fork published to Maven Central, LGPL variant, pinned to an
exact version. Only `-c copy` remuxing (plus metadata/thumbnail embedding where supported). No
re-encoding.

**Alternatives.** FFmpegKitNext (source-only — would require owning a toolchain and release
cadence); a custom minimal FFmpeg build; no merging at all (loses 1080p-on-TikTok class results).

**Consequences.** Native payload per ABI; LGPL attribution obligations and an in-app licences screen;
a dependency on a small community project — mitigated by pinning and by keeping single-file
downloads functional if merging is unavailable.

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

## ADR-005 — Publish downloads through MediaStore to `Movies/Grabber/`

**Status:** Accepted

**Context.** Users must be able to use the files outside the app. Broad storage permissions are
unnecessary and hostile; scoped storage is mandatory on modern Android.

**Decision.** Write to app-private temp, then insert into `MediaStore.Video` with
`RELATIVE_PATH = Movies/Grabber`, `IS_PENDING = 1`, stream the bytes, clear the flag, read back size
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

**Status:** Proposed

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

## ADR-010 — Licence not yet selected

**Status:** Open

**Context.** The README references open-source licences; the About screen must show them. The
project owner has not chosen a licence for the application code.

**Decision.** Pending. Third-party components already carry their own licences (PSF, MIT, LGPL,
Unlicense) and are listed in `docs/ANDROID_INTEGRATION.md` §11 and will appear in-app.

**Consequences.** No `LICENSE` file is added until chosen. This does not block development, but a
release should not ship without it.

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
