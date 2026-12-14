# Security and Privacy

**Status:** policy fixed in Phase 1; enforced from the first line of code.

---

## 1. Privacy posture

ClipMate is local-first by design:

- **No account, no backend, no analytics, no crash reporting, no ad SDK.**
- A URL you paste is used for exactly one thing: asking the platform for the media, on the device.
- Nothing about your library leaves the device. There is no sync.
- The app makes network requests only as part of a download you started.

If a future feature needs any of this to change, it requires an ADR and an explicit, revocable user
opt-in — not a default-on setting.

## 2. Data inventory

| Data | Where it lives | Leaves device? |
|---|---|---|
| Source URLs | `download_jobs.source_url` (SQLite, app-private) | only as the download request |
| Video metadata | SQLite | no |
| Downloaded media | `Movies/ClipMate/` via MediaStore | only if you share it |
| Settings | SQLite | no |
| Temp files | app-private cache, deleted after use | no |
| Logs | logcat, debug builds only | no |

Retention: media until you delete it; history until you clear it; temp files never outlive a job.

## 3. URL handling rules

1. Scheme allowlist: `https` only. `http`, `file:`, `content:`, `javascript:`, `data:` rejected.
2. Host allowlist: exact suffix match against supported platforms (`RULES.md` §11.1). Subdomain
   matching must not accept `facebook.com.evil.tld` — compare on label boundaries, not `endsWith`
   alone.
3. Reject embedded credentials (`user:pass@`), non-default ports, and control characters.
4. Normalise before storage, but keep the original for Retry and for "copy source link".
5. Only the first supported URL in a shared text blob is used; everything else is discarded.

## 4. Native boundary hardening

- Kotlin exposes named operations only. **No** arbitrary command execution, no Python `eval`, no
  shell interpolation, no file-path parameter supplied by JS that escapes app or MediaStore paths.
- yt-dlp options are constructed in native code, not passed as an opaque option string from JS.
- Temp paths are generated natively from the job id; a caller cannot point the downloader at
  `../..` or at another app's directory.
- Every JS → native payload is Zod-validated; native output is Zod-validated on arrival. A payload
  shape mismatch is an error, not a coercion.
- Python exceptions are caught at the bridge and reduced to `{ code, message, retryable }`.

## 5. Storage security

- Working files: app-private `cacheDir/downloads/<jobId>/`. Not world-readable, deleted on success,
  failure and cancellation.
- Published files: MediaStore `Movies/ClipMate/`, owned by the app, shared only through content URIs
  the user explicitly triggers (share sheet, open-with).
- No `MANAGE_EXTERNAL_STORAGE`, no `READ/WRITE_EXTERNAL_STORAGE`. The app never browses the user's
  other media.
- Filenames are sanitised (§`ANDROID_INTEGRATION` §6) to prevent path traversal and invalid names.
- Nothing sensitive is written to `externalCacheDir`, which other apps can read on older APIs.

## 6. Permissions

| Permission | When requested | If denied |
|---|---|---|
| `INTERNET` | manifest | app cannot download — surfaced as a fatal, explained state |
| `POST_NOTIFICATIONS` | first time a download starts | downloads still work; progress shown in-app only |
| `FOREGROUND_SERVICE(_DATA_SYNC)` | manifest | background strategy adapts (job scheduler path) |
| Wi-Fi state | read when `wifi_only` is enabled | download queues with an explanation |

Never requested: storage/media permissions, contacts, location, camera, microphone, background
location, `QUERY_ALL_PACKAGES`.

`READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` and `SYSTEM_ALERT_WINDOW` are explicitly removed
from the merged manifest (`tools:node="remove"`); the first two are pulled in by `expo-file-system`
for legacy APIs the app does not call, and the third is re-added only by the debug manifests for the
development menu. `android:allowBackup="false"` keeps the job database — and the URLs in it — out of
cloud backups. minSdk 29 is what makes the permission-free MediaStore path possible (ADR-014).

## 7. Logging

- Debug builds: log stage transitions, error codes, durations, byte counts. **Never** full URLs,
  cookies, headers or file contents.
- Release builds: no verbose logging; fatal diagnostics only, and nothing that identifies content.
- If remote diagnostics are ever added, it is opt-in, redacted, and documented in an ADR first.

## 8. Secrets and repository hygiene

- Keystores, `*.jks`, `*.keystore`, `.env*`, `secrets.properties` are git-ignored.
- Signing credentials live in a password manager / CI secret store, never in the repo.
- No tokens for any service exist in this app today. If that changes, they never land in git.

## 9. Content and legal boundaries

- Public content only. No login, cookie import, DRM circumvention, private-content access, or
  paywall bypass.
- No watermark removal, cropping, or overlaying of creator attribution.
- The About screen and README state that the user is responsible for having the right to download
  the content they save and for respecting each platform's terms.

## 10. Dependency and supply chain

- Analytics-free, minimal dependency surface. Each new package needs a maintenance and licence check
  (`RULES.md` §15).
- Native AARs are pinned to exact versions; checksums are recorded where the publisher provides them.
- yt-dlp is pinned and updated deliberately, with smoke tests on both platforms before merge.
- `npm audit` and `npx expo-doctor` run as part of release preparation; findings are triaged, not
  ignored.
- Bundled binaries (Python, FFmpeg) and their licences are listed in the app's licences screen and
  `licences/`.

## 11. Threat notes

| Threat | Mitigation |
|---|---|
| Malicious link crafted to exploit the extractor | yt-dlp only, host allowlist, no option strings from JS |
| Another app reading temp media | app-private storage, cleanup after every job |
| Accidental URL leak in a screenshot/crash report | URLs never rendered in errors; no crash reporter |
| Overbroad storage permission abuse | MediaStore only; no all-files access |
| Replay of a saved URL after the app changes | Retry re-extracts; stale formats never reused |
| Malicious filename from a video title | sanitisation, length cap, MediaStore-assigned name captured |
