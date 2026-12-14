---
name: clipmate-project
description: Use for any work inside the ClipMate Android video downloader — architecture boundaries, the yt-dlp/Chaquopy/FFmpeg native engine, MediaStore publishing, background downloads, SQLite schema, and the repository's coding rules. Load before changing code or writing docs in this repo.
---

# ClipMate — project skill

ClipMate is an Android app that downloads public Facebook and TikTok videos with the official
yt-dlp extractors. Local-first, no backend. Three tabs: Home, Saved, Settings. Accent `#F97316`.

## Read first

| File | Why |
|---|---|
| `AGENTS.md` | orientation, stack baseline, structure, commands |
| `RULES.md` | enforceable rules — violations block the change |
| `docs/PRODUCT_SPEC.md` | what is in and out of scope |
| `docs/ARCHITECTURE.md` | layers, native contract, lifecycle |
| `docs/DECISIONS.md` | why the stack looks the way it does |

## The five rules that matter most

1. **Never fake a download.** No mock progress, no stub completion, no placeholder file. If the
   native engine is not proven, the feature is not built.
2. **The ceiling is a ceiling.** Format selection never exceeds the configured resolution and never
   falls silently upward.
3. **SQLite owns facts; Zustand mirrors them.** Settings and job history live in
   `app_settings`/`download_jobs`. A store value that disagrees with the database is stale.
4. **The native module is the only path to yt-dlp.** Screens and components never import it; only
   `src/features/downloader/native/**` does, and every payload is Zod-parsed.
5. **Public content only.** No login walls, DRM, private access, or watermark removal.

## Where things go

```text
src/app/**            routes — composition only
src/components/ui/**  design-system primitives (no feature imports)
src/features/**       use cases; downloader owns the native port
src/lib/database/**   the only place SQL exists
modules/clipmate-downloader/**  Kotlin + Chaquopy + FFmpeg + MediaStore
docs/**               spec, architecture, decisions
```

## Reference files

- `references/architecture.md` — layer rules, native contract, error codes, recovery sequence.
- `references/downloader.md` — format selection algorithm, yt-dlp options, progress and cancel.
- `references/android.md` — Chaquopy/FFmpeg build facts, MediaStore publishing, background APIs,
  device requirements.

## Working agreements

- Conventional Commits, atomic, `--no-ff` merges into `develop`, phases tagged on `main`.
- Update the matching `docs/` file in the same commit as the behaviour change.
- Quality gates: `lint`, `typecheck`, tests, and a real-device check for anything touching downloads,
  storage or theming.
- Skills to load alongside this one: `expo-overview` (routing to the rest), `expo-module` for the
  Kotlin bridge, `expo-sqlite` for schema work, `vercel-react-native-skills` for list/perf work,
  `expo-design-system` for tokens.
