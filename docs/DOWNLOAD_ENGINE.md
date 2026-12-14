# Download Engine

**Status:** contract and TypeScript implementation exist. The Kotlin/Python side is written but has
not been compiled or measured on a device; anything marked *unverified* needs the checklist in
`docs/ANDROID_INTEGRATION.md` §9.

---

## 1. Boundaries

The UI never talks to yt-dlp. It talks to a service that owns jobs and emits typed snapshots.

```ts
// src/features/downloader/native/port.ts
export interface DownloaderPort {
  probe(): Promise<EngineInfo>;
  extract(url: string): Promise<ExtractedVideo>;
  start(request: StartRequest): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
  getJob(jobId: string): Promise<{ jobId: string; status: JobStatus } | null>;
  deleteVideo(fileUri: string): Promise<boolean>;
  subscribe(listener: (event: PortEvent) => void): () => void;
}
```

`src/features/downloader/download-manager.ts` owns the state machine and persistence;
`native/` is the only place that imports the Expo module; `format-selector.ts` is pure.

## 2. URL handling

1. Trim, reject whitespace/control characters, require `https`.
2. Parse with `URL`; reject credentials, non-default ports, punycode lookalikes.
3. Match host against the allowlist:
   `facebook.com`, `www.facebook.com`, `m.facebook.com`, `web.facebook.com`, `fb.watch`,
   `tiktok.com`, `www.tiktok.com`, `m.tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`.
   (Confirm the set against yt-dlp extractor behaviour in Phase 2; TikTok short hosts redirect.)
4. Classify platform, and record a canonical form for duplicate detection: lowercase host, strip
   tracking params (`fbclid`, `utm_*`, `_r`, `_t`, `is_from_webapp`), strip trailing slash, keep the
   path and the video id.
5. Zod schema returns `{ ok: true, url, platform, canonicalUrl }` or `{ ok: false, code }`.

Sharing into the app: the Android share intent (`text/plain` or a URL in `EXTRA_TEXT`) is parsed,
the first supported URL is extracted, and Home is prefilled. No clipboard polling, ever.

## 3. Extraction

`extract()` runs yt-dlp in metadata-only mode (`extract_info(url, download=False)`), then normalises.

```ts
type RawFormat = {
  formatId: string; ext: string;
  height?: number; width?: number; fps?: number;
  vcodec?: string; acodec?: string;
  tbr?: number; abr?: number;
  filesize?: number; filesizeApprox?: number;
  protocol?: string;
};
```

Normalisation rules: drop storyboard/none codecs, drop formats with no `url` and no drm-free flag,
mark `hasVideo`/`hasAudio`, compute `estimatedBytes`, and keep `formatId` **only as an opaque token
for the current extraction** — never persist it and reuse it across downloads, because format ids are
extractor-specific and change.

Metadata kept: id, title, description (truncated), thumbnail URL, duration, uploader, platform,
webpage URL and chapters (`startTime`, `endTime`, `title`). Missing fields are `null`, never
`undefined` (avoids JSON round-trip loss).

## 4. Format selection

Pure function: `selectFormat(formats, { maxHeight, container, ffmpegAvailable }) → Selection`.

```text
candidates = formats with hasVideo
if maxHeight != null: candidates = candidates where height <= maxHeight
if candidates is empty:
    if maxHeight == null -> fail NO_FORMAT_BELOW_CEILING (nothing available at all)
    else                  -> fail NO_FORMAT_BELOW_CEILING (report the ceiling)

score(format):
    height (higher better) > combined av (better) > container match > bitrate (higher better)

if any candidate hasAudio and container matches -> choose best combined, done.
else:
    video = best video-only candidate
    audio = best audio candidate (prefer m4a/aac when target is mp4, else best abr)
    if audio is null -> fail NO_AUDIO_STREAM
    if !ffmpegAvailable -> fail MERGE_UNAVAILABLE
    choose best video that merges cleanly into the container
    result = { kind: 'merge', video, audio }
```

Ranking tables:

| Target | Preferred video codec order | Preferred audio |
|---|---|---|
| MP4 | h264/avc1 → hevc/h265 (if device decodes; verify) → others | aac/m4a |
| MKV | any → fallen back from MP4 when streams are incompatible | opus/vorbis/aac |
| Auto | MP4 if achievable without incompatible combos, else MKV | container-appropriate |

Hard rules:

- Never exceed `maxHeight`, even if the only satisfying format is `maxHeight - 100`.
- Never return a video-only selection without deciding the audio path.
- Selection is deterministic for identical input (tie-break by `formatId` for stability).
- Selection is unit-tested against recorded format fixtures for both platforms, including the
  pathological cases in §8.

## 5. yt-dlp invocation

Selection happens in TypeScript, not in a yt-dlp format expression: the manager passes the chosen
`videoFormatId` and, for split streams, `audioFormatId`. Each stream is fetched separately:

```text
format: <explicit format id>
```

The two files are then remuxed by the native module with FFmpeg `-c copy`; yt-dlp is never asked to
merge, because the FFmpeg CLI does not exist on the device (only the FFmpegKit library does).

Key options, as implemented in `clipmate/downloader.py`:

| Option | Value |
|---|---|
| `outtmpl` | `<cache>/downloads/<jobId>/video.%(ext)s` (and `audio.%(ext)s`) |
| `format` | explicit id from the selector |
| `noplaylist` | true (one URL = one video) |
| `continuedl` | true |
| `retries` / `fragment_retries` | 3 / 3; no infinite retry |
| `concurrent_fragment_downloads` | 1 (mobile network, battery) |
| `progress_hooks` | one hook → `EngineControl.onProgress(json)` |
| `quiet`, `no_warnings`, `noprogress` | true (the app surfaces errors itself) |

After the streams finish, the native module runs one FFmpeg `-c copy` pass that can embed chapters
(from a generated `ffmetadata` file), title/artist/comment tags, subtitles (`mov_text` in MP4) and
cover art (re-encoded to MJPEG, because yt-dlp often saves WebP and the MP4/Matroska muxers reject
WebP artwork). Each extra is optional: a failing extra is retried with fewer extras, so a subtitle
or cover-art problem cannot silently remove chapters. Audio-only selections take the same pass with
their audio file as the source.

Chapters are normalised in `extractor.py`: extractors are not required to provide `end_time` (YouTube
usually omits it), so a missing end is derived from the next chapter or the video duration.

Cookie handling: **none**. No authentication, no cookie import. Login-walled content fails with
`LOGIN_REQUIRED`.

## 6. Progress

```ts
type DownloadProgress = {
  jobId: string;
  status: 'queued' | 'downloading' | 'merging' | 'finalizing';
  downloadedBytes: number;
  totalBytes: number | null;            // null when unknown — never fabricated
  speedBytesPerSecond: number | null;
  etaSeconds: number | null;
};
```

- Source: yt-dlp `progress_hook` dict (`downloaded_bytes`, `total_bytes`,
  `total_bytes_estimate`, `speed`, `eta`, `status`), normalised to the shape above by Python.
- `total_bytes` falls back to `total_bytes_estimate`; if both are absent the field is `null` and the
  UI shows transferred bytes with an indeterminate bar.
- Emission to JS is throttled to ≤ 4 Hz by the manager; SQLite persistence to ≤ 1 Hz.
- Merge and finalise phases have no byte progress; the status carries the meaning and the bar stays
  at 100% of download while the label changes. The Kotlin engine emits one progress event at each
  transition (`merging`, `finalizing`) using the last known byte counts.
- Terminal outcomes arrive once, on `onFinished`, with `outcome`, an optional published file and an
  optional error. A row reaches `completed` only when a non-null `fileUri` and a positive file size
  were persisted (the schema has a CHECK for this).

## 7. Cancellation, failure, recovery

| Case | Behaviour |
|---|---|
| User cancel | set cooperative flag checked by the Python progress hook → job closes as `cancelled` → temp deleted |
| Pause | same flag plus `pauseRequested`; job closes as `paused` and the `video.*`/`audio.*` files (including `.part`) are kept |
| Network loss | retryable `NETWORK_UNAVAILABLE`; partial streams kept for Retry/Resume |
| Disk full | `DISK_FULL`, partial streams kept, no partial publish |
| Extractor error | map to `VIDEO_UNAVAILABLE` / `LOGIN_REQUIRED` / `EXTRACT_FAILED` |
| Merge failure | `MERGE_FAILED`; the separate stream files are kept so Retry can retry the merge without re-downloading |
| Process killed | on next start, the row is non-terminal but `getJob()` returns `null` → `paused` + `INTERRUPTED`, partial temp files kept |
| App updated mid-job | same as above; a stale progress value is never shown as active |
| Duplicate submit | existing active job for canonical URL → `DUPLICATE_JOB`, no enqueue |

Resume is implemented for both single-stream and split video+audio jobs. A paused/failed job keeps
its temp directory; Retry/Resume re-extracts, then yt-dlp opens the existing `.part` file and
continues from its current length (`continuedl`). The Kotlin state is seeded with the persisted byte
count and Python reports the bytes already on disk before the first network hook, so the UI never
flashes 0% and the DB is never overwritten with a zeroed value. A stream that finished before the
pause is skipped by yt-dlp and counted from its real file size, so a merged job's percentage stays
monotonic across a pause in the audio stream.

Only completed jobs and user cancellations delete their temp directory. Paused/failed/interrupted
jobs keep it; the engine prunes directories untouched for seven days so dismissed jobs cannot grow
the cache without bound.

Atomicity: the merged output is validated (readable, size > 0, expected stream present) **before**
MediaStore publication, and the job only becomes `COMPLETED` after publication returns a URI.

## 8. Edge cases with dedicated tests

- Only 1440p exists and the ceiling is 1080 (must pick ≤1080 or fail, never 1440).
- Video-only streams with no audio track offered at all → `NO_AUDIO_STREAM`.
- HLS/DASH fragmented formats whose `filesize` is unknown.
- Format with `height: null` (unknown dimensions) — treat as ineligible for a resolution ceiling.
- MP4 ceiling requested but only VP9/Opus available → MKV, or MP4 after stream copy (verify codec
  compatibility rather than assuming).
- Duplicate URL with different tracking parameters → same canonical URL.
- Same video shared as `/reel/` and `/videos/` variants → same canonical id if extractor agrees.
- Cancellation during the merge step, not the download step.

## 9. Error copy mapping (excerpt)

| Code | User copy | Retryable |
|---|---|---|
| `UNSUPPORTED_URL` | "ClipMate handles public Facebook and TikTok links." | no |
| `VIDEO_UNAVAILABLE` | "This video is no longer available." | no |
| `LOGIN_REQUIRED` | "This video is private or needs a login, so it can't be saved." | no |
| `NO_FORMAT_BELOW_CEILING` | "No format at or below your 720p limit was offered. Raise the limit in Settings." | no |
| `NETWORK_UNAVAILABLE` | "Connection lost. Check your network and try again." | yes |
| `DISK_FULL` | "Not enough storage. Free some space and retry." | yes |
| `MERGE_FAILED` | "Couldn't combine the video and audio streams." | yes |
| `INTERRUPTED` | "The download was interrupted. Try again." | yes |

Full table lives with the code in `src/features/downloader/errors.ts`.

## 10. Concurrency

- Settings allow 1–3 simultaneous downloads; default 1.
- Kotlin enforces the limit with a bounded executor; the queue is FIFO by `created_at`.
- Each job gets its own temp directory and its own yt-dlp instance — no shared mutable state.
- Wi-Fi-only setting is checked both at enqueue and immediately before network activity; a violation
  moves the job to `PAUSED(WAITING_FOR_WIFI)` only if pause is real, otherwise it queues and the UI
  explains why nothing is progressing.
