# Changelog

All notable changes to Grabber are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Entries are added under `Unreleased` while in development and moved under a version heading when a
phase milestone is tagged on `main`.

## [Unreleased]

Nothing yet. Phase 2 (native downloader proof of concept) begins next.

## [0.0.1] - 2026-12-09

Phase 1: repository and engineering foundation. No application code yet.

### Added

- Git repository with `main` (releasable), `develop` (integration) and per-phase work branches.
- Agent skills installed and committed: 25 Expo skills (`expo-overview`, `expo-router`,
  `expo-design-system`, `expo-native-ui`, `expo-ui`, `expo-animation`, `expo-module`,
  `expo-dev-client`, `expo-data-fetching`, `expo-examples`, `expo-upgrade`, …),
  `vercel-react-native-skills`, and the official `expo-sqlite` skill, with `skills-lock.json`.
- Project-specific skill `.agents/skills/grabber-project/` with `architecture.md`,
  `downloader.md` and `android.md` references.
- Repository hygiene: `.gitignore` (Expo, Android build output, Chaquopy bytecode, signing material),
  `.gitattributes` (LF normalisation, binary markers) and `.editorconfig`.
- [`AGENTS.md`](AGENTS.md) — orientation, verified stack constraints, structure, skills, commands.
- [`RULES.md`](RULES.md) — enforceable rules for TypeScript, components, native boundaries, state
  ownership, database access, errors, performance, accessibility, security, commits and dependencies.
- [`README.md`](README.md) — product summary, status, prerequisites and documentation index.
- Documentation set under [`docs/`](docs/): product specification, architecture, tech stack,
  UI/UX guidelines, Android integration, download engine, database schema, security and privacy,
  testing, build and release, and an ADR log.

### Notes

- Verified during research: yt-dlp requires Python ≥ 3.11; Chaquopy 17.2 supports Python 3.10–3.15
  and AGP 7.3–9.5; upstream FFmpegKit is retired with binaries withdrawn; Expo SDK 58 is current.
- The embedded yt-dlp engine is **not** yet proven on device. That is Phase 2 and blocks all
  downloader-dependent work.
