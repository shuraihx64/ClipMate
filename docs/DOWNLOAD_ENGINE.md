# Download Engine

**Status:** contract fixed in Phase 1; implementation in Phase 2 (native POC) and Phase 6 (app
integration). Behaviours marked *planned* are not yet measured on Android.

---

## 1. Boundaries

The UI never talks to yt-dlp. It talks to a service that owns jobs and emits typed snapshots.

```ts
// src/features/downloader/downloader.types.ts
export interface VideoDownloader {
  probe(): Promise<EngineVersions>;
  extract(url: string): Promise<Extraction>;
  start(request: StartRequest): Promise<{ jobId: string }>;
  cancel(jobId: string): Promise<void>;
  retry(jobId: string): Promise<{ jobId: string }>;
  subscribe(listener: (event: DownloadProgressEvent) => void): () => void;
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
webpage URL. Missing fields are `null`, never `undefined` (avoids JSON round-trip loss).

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

## 5. yt-dlp invocation (planned)

Rather than hand-building format ids in most cases, rely on yt-dlp's own expression support where it
is sufficient, and fall back to explicit stream ids only for merges:

```text
-bestvideo*[height<=1080]+bestaudio/best[height<=1080]
```

Key options:

| Option | Value |
|---|---|
| `outtmpl` | `<temp>/<jobId>/%(title).120B.%(ext)s` |
| `format` | expression or explicit ids from the selector |
| `merge_output_format` | `mp4` / `mkv` |
| `noplaylist` | true (one URL = one video) |
| `continuedl` | true |
| `retries` / `fragment_retries` | small, bounded; no infinite retry |
| `concurrent_fragment_downloads` | 1 by default (mobile network, battery) |
| `progress_hooks` | one hook → event emitter |
| `postprocessor_hooks` | stage transitions for merge |
| `writesubtitles` | from settings, `en` + original when available |
| `writethumbnail` / `embedthumbnail` | per settings, only when the container supports it |
| `addmetadata` | per settings |
| `nopart` | false (keep `.part` so resume is possible) |
| `quiet`, `no_warnings` | true (we surface errors ourselves) |

Cookie handling: **none**. No authentication, no cookie import. Login-walled content fails with
`LOGIN_REQUIRED`.

## 6. Progress

```ts
type DownloadProgressEvent = {
  jobId: string;
  status: 'DOWNLOADING' | 'MERGING' | 'FINALIZING';
  downloadedBytes: number;
  totalBytes: number | null;      // null when unknown — never fabricated
  speedBps: number | null;
  etaSeconds: number | null;
  fragmentIndex?: number;
  fragmentCount?: number;
};
```

- Source: yt-dlp `progress_hook` `d` dict (`downloaded_bytes`, `total_bytes`,
  `total_bytes_estimate`, `speed`, `eta`, `filename`, `status`).
- `total_bytes` falls back to estimate; if both absent → `null` and the UI shows transferred bytes
  with an indeterminate bar.
- Emission to JS is throttled to ~4 Hz; SQLite persistence to ~1 Hz.
- Merge/finalise phases have no byte progress; status carries the meaning and the bar stays at 100%
  of download while the label changes.

## 7. Cancellation, failure, recovery

| Case | Behaviour |
|---|---|
| User cancel | set cooperative flag → interrupt read → delete temp dir → `CANCELLED` |
| Network loss | retryable `NETWORK_UNAVAILABLE`; keep `.part`; offer Retry |
| Disk full | `DISK_FULL`, delete temp, no partial publish |
| Extractor error | map to `VIDEO_UNAVAILABLE` / `LOGIN_REQUIRED` / `EXTRACT_FAILED` |
| Merge failure | `MERGE_FAILED`; keep separate streams temporarily in dev builds only |
| Process killed | on next start, job is `QUEUED`/`DOWNLOADING` with a dead worker → `INTERRUPTED` |
| App updated mid-job | treat as interrupted; never trust a stale progress value |
| Duplicate submit | existing active job for canonical URL → focus it (`DUPLICATE_JOB`), do not enqueue |

Resume: yt-dlp `continuedl` reuses `.part` files. Resume is only surfaced as a UI concept
(`PAUSED`) if the POC proves it works per format; otherwise the button is Retry, and the app still
benefits from file-level continuation internally.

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
| `UNSUPPORTED_URL` | "Grabber handles public Facebook and TikTok links." | no |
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
