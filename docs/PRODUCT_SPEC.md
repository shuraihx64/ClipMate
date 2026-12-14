# Product Specification

**Product:** ClipMate · **Platform:** Android · **Status:** Phase 1 (specification frozen, not built)

---

## 1. Problem

Saving a Facebook or TikTok video on Android today means ad-heavy web downloaders, browser
extensions that do not exist on mobile, or desktop round-trips. ClipMate reduces it to one gesture
and keeps the result organised on the device.

## 2. Promise

> Copy a link. Open ClipMate. Tap Download. The video is in Saved.

Constraints that follow from that promise:

- No quality dialog, format screen or confirmation step during a download. Preferences are set once
  in Settings.
- No account, sign-in or subscription.
- No upload of the URL or media to any server operated by this project.
- Results stay on the device, in a folder the user can reach outside the app.

## 3. Users and jobs to be done

| User | Job |
|---|---|
| Casual saver | "Keep this TikTok before it disappears." |
| Collector | "Archive videos I'm allowed to keep, organised and searchable." |
| Data-conscious user | "Download without handing my links to an ad-farm site." |

Success is measured by: tap-to-download ratio, downloads completed without manual retry, and zero
occurrences of a job marked complete whose file is missing.

## 4. Supported sources

| Source | URL shapes in scope | Notes |
|---|---|---|
| Facebook | `facebook.com/watch?v=…`, `/reel/<id>`, `/videos/<id>`, `fb.watch/<id>`, `/share/v/…` | Public posts only. Login-walled content is out of scope and must fail with a clear message. |
| TikTok | `tiktok.com/@user/video/<id>`, `vm.tiktok.com/<short>`, `vt.tiktok.com/<short>` | Public videos only; redirects resolved by the extractor. |

Unsupported hosts are rejected before any native work starts. Additional platforms are a
post-1.0 extension; the platform detector and format selector must not hardcode two platforms in
ways that prevent it.

## 5. Core flows

### 5.1 Download from Home

1. User copies a link elsewhere, or shares it to ClipMate from another app.
2. User pastes (explicit Paste button) or clears the field.
3. User taps **Download**.
4. App validates the URL shape and host → inline error if unsupported.
5. App checks for an existing job with the same canonical URL that is active or completed → informs
   the user instead of duplicating.
6. App creates a persistent job, reads Settings, resolves platform, extracts metadata, selects a
   format at or below the quality ceiling, and starts the native download.
7. Job card shows stage, progress, speed, ETA and size as they arrive.
8. On success the file is published to `Movies/ClipMate/` and the job appears in Saved.

Nothing in steps 3–8 requires another user decision.

### 5.2 Manage an active download

Cancel is always available and must actually stop the native work and clean partial files.
Pause/resume is shown **only** if the engine proves support for that format; fake pause is
prohibited. Retry is offered for retryable failures.

### 5.3 Library use

Open in a player, share via content URI, open with another app, copy the source URL, view details,
delete (with confirmation), reveal location in the file manager when the platform allows it.

### 5.4 Configure once

Quality ceiling, container, subtitles, metadata, thumbnail embedding, Wi-Fi-only, concurrency,
destination and theme. Every change persists immediately and applies to the next download.

---

## 6. Screens

Exactly three bottom-navigation destinations: **Home**, **Saved**, **Settings**.
Detail and modal routes are allowed; extra top-level tabs are not.

### 6.1 Home

Header with mark, "ClipMate", subtitle "Save videos your way." and an activity indicator when jobs
run. URL card with multiline input, Paste, Clear, validation hint. Full-width Download button that
is disabled only for empty/invalid input. Activity section listing active then recent jobs.

Job card content: thumbnail, title, platform, quality, transferred/total size, speed, ETA,
percentage, stage badge, contextual actions.

Stages: `QUEUED`, `EXTRACTING`, `DOWNLOADING`, `MERGING`, `FINALIZING`, `COMPLETED`, `FAILED`,
`CANCELLED`, `PAUSED` (only if genuinely supported).

Empty activity state explains the one-step flow without pretending to be a download.

### 6.2 Saved

Header: "Saved", count, search. Virtualized list of completed videos: thumbnail, title, platform
badge, resolution, size, duration, download date. Search by title; filter by platform; sort newest,
oldest, largest. Empty state:

> **No saved videos yet**
> Your downloaded videos will appear here.
> [Go to Home]

### 6.3 Settings

Grouped rows: Download (quality, format, extras, Wi-Fi only, concurrency, location), Appearance
(theme with previews), Storage (used size, count, free space, manage, clear history, clear failed
jobs, delete files), About (version, yt-dlp version, source links, licences, privacy, terms).

Distinguish clearly between *removing a history record* and *deleting the video file*. Destructive
actions confirm; history cleanup of failed jobs may confirm once and then be silent.

---

## 7. Quality and format rules

Quality is a **ceiling**, never a target to exceed:

| Setting | Behaviour |
|---|---|
| Best available | Highest resolution with audio, preferring MP4-compatible |
| 2160/1440/1080/720/480/360 | Best format at or below the ceiling; fall back downward; never upward |

If nothing satisfies the ceiling, fail with `NO_FORMAT_BELOW_CEILING` and explain which ceiling was
selected. Container preference MP4 → MKV → original; MP4 is preferred only when the streams allow it
without re-encoding. Merge with FFmpeg stream copy.

## 8. Non-functional requirements

- **Reliability:** a download survives navigation and backgrounding; survives process death via
  reconciliation; never marks an incomplete file complete.
- **Performance:** list scrolling at 60fps on a mid-range device; progress updates do not re-render
  the whole screen; no media buffered in JS memory.
- **Privacy:** no network calls except those the download itself requires.
- **Accessibility:** screen-reader labelled controls, AA contrast in all themes, usable at 200%
  font scale, 48dp targets.
- **Security:** allowlisted hosts, parameterized storage access, no secrets in logs or repo.

## 9. Out of scope for 1.0

- Platforms beyond Facebook and TikTok (structure must allow it).
- Playlists/channels, audio-only extraction, editing/trimming.
- Login/cookie-authenticated or private content.
- DRM bypass or watermark removal — prohibited outright, not deferred.
- Cloud sync, accounts, cross-device library.
- iOS.

## 10. Acceptance criteria

**App** — launches; orange accent; three tabs navigate; bottom bar persists; Light, Dark and AMOLED
render correctly app-wide including dialogs; theme choice persists across restarts; Android back
behaves per platform rules.

**Downloading** — official yt-dlp works on device for both platforms; paste works; download starts
on tap with no quality/format/confirm step; ceiling respected with downward fallback; progress is
real (bytes, speed, ETA); cancel stops work and cleans up; FFmpeg merge succeeds; failures are
actionable; duplicates are prevented.

**Android** — downloads continue while backgrounded; notification shows progress with cancel and
open actions; files publish to `Movies/ClipMate/` with correct MIME types; files remain accessible
after restart; stale jobs reconcile on start; release APK installs and runs.

**Saved** — real files only; playback, share, open-with, delete, copy URL, details all work; search,
filter and sort work; DB and filesystem stay consistent after external deletion.

**Engineering** — strict TypeScript with no `any` leaks at boundaries; typed native contract;
migrations run forward from empty and from v1; documented skills used; docs match code; automated
tests pass; no mock download path remains in the tree; release build verified on a physical device.

## 11. Deliberate exclusions in the UI

- No quality picker during download.
- No "download complete" modal — the job card and notification are the feedback.
- No onboarding carousel; the empty activity state teaches the flow.
- No permission request at launch besides what Android itself requires.
