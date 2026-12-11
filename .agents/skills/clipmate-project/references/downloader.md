# Downloader — condensed reference

Full detail: `docs/DOWNLOAD_ENGINE.md`. Read before touching `src/features/downloader/**` or
`modules/clipmate-downloader/**`.

## URL intake

1. `https` only; reject credentials, odd ports, control characters.
2. Host allowlist on label boundaries: `facebook.com`, `www./m./web.` subdomains, `fb.watch`,
   `tiktok.com`, `m./www.` subdomains, `vm.tiktok.com`, `vt.tiktok.com`.
3. Canonicalise for dedupe: lowercase host, strip `fbclid`/`utm_*`/`_r`/`_t`/`is_from_webapp`,
   trailing slash; keep platform + video id.
4. Return `{ ok: true, url, platform, canonicalUrl }` or `{ ok: false, code }`.

## Format selection (pure, testable)

```text
video candidates = formats with video and height <= ceiling (unknown height excluded)
if none                      → NO_FORMAT_BELOW_CEILING (name the ceiling in the message)
best combined A/V in container → done
else best video + best audio  → merge
   no audio                   → NO_AUDIO_STREAM
   ffmpeg missing             → MERGE_UNAVAILABLE
```

Ranking: height desc → combined over split → container match → bitrate desc → `formatId` for stable
ties. Never exceed the ceiling. Never return video-only without an audio decision.

**Format ids are per-extraction tokens.** Never persist them or reuse them on a later download.

## yt-dlp options that matter

| Option | Value |
|---|---|
| `outtmpl` | `<temp>/<jobId>/%(title).120B.%(ext)s` |
| `merge_output_format` | `mp4` / `mkv` |
| `noplaylist` | `true` |
| `continuedl` | `true` |
| `concurrent_fragment_downloads` | 1 |
| `nopart` | `false` (keeps resume possible) |
| `quiet`, `no_warnings` | `true` |
| cookies | none — no auth, no cookie import |

## Progress

Use `progress_hook` fields `downloaded_bytes`, `total_bytes` / `total_bytes_estimate`, `speed`,
`eta`, `status`. Emit to JS ~4 Hz, persist ~1 Hz. Missing total → `null`, indeterminate bar. Merge
and finalise carry status, not bytes.

## Cancel and recovery

- Cooperative cancel flag checked in the hook + interrupt the read.
- Cancel/fail → delete temp dir → terminal status.
- Keep `.part` on network failure so `continuedl` can resume.
- Only expose `PAUSED` if resume is genuinely verified for the formats we meet; otherwise Retry.
- Publish atomically: verify readable, size > 0, expected streams → MediaStore → only then COMPLETED.

## Duplicate handling

Before insert: active job with same `canonical_url` → focus it, return `DUPLICATE_JOB`. The DB also
has a partial unique index on active canonical URLs as a race guard.

## Test expectations

Recorded fixtures for one Facebook and one TikTok format list. Cover every ceiling, combined vs
split, missing audio, unknown height, MP4-incompatible codecs, ties, and the no-format case.
