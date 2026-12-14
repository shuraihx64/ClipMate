# RULES.md

Enforceable engineering rules for ClipMate. `AGENTS.md` explains the project; this file is the
checklist a reviewer (human or agent) applies to every change.

Language: **MUST** is a hard requirement, **SHOULD** is a default that needs a reason to break,
**MAY** is optional. Breaking a MUST requires an ADR in `docs/DECISIONS.md` in the same change.

---

## 1. TypeScript

1. `strict: true` in `tsconfig.json`. `noUncheckedIndexedAccess` and
   `exactOptionalPropertyTypes` SHOULD be enabled.
2. `any` MUST NOT appear. Use `unknown` plus a Zod parse at the boundary.
3. External input MUST be validated with Zod before use: native module payloads, yt-dlp JSON,
   deep-link params, settings read from storage, URLs typed by the user.
4. Every exported function in `src/features/**` and `src/lib/**` MUST have explicit parameter and
   return types. Inference is fine for local variables.
5. Discriminated unions MUST model job state:
   `{ status: 'downloading'; downloadedBytes: number } | { status: 'failed'; error: DownloadError }`.
   Parallel booleans (`isLoading`, `isError`, `isDone`) MUST NOT replace a union.
6. `enum` MUST NOT be used for values crossing the native boundary; use string literal unions so
   Kotlin and TypeScript agree on the wire format.
7. `as` casts MUST NOT silence a type error. `satisfies` or a parser function is required instead.
8. Non-null assertions (`!`) are allowed only for values the line above genuinely proved.

## 2. Components

1. One component per file; file name matches the component (`DownloadCard.tsx`).
2. Function components with hooks only. No class components.
3. Props are a named `interface` with an explicit return type on the component.
4. Components present; they do not fetch, migrate or decide business outcomes. Data arrives via
   props or a hook from `src/features/**`.
5. Screens/routes (`src/app/**`) compose. A route file over ~80 lines MUST move logic into a hook
   or a component under `src/components/<area>/`.
6. Design-system primitives live in `src/components/ui/**` and MUST NOT import from
   `src/features/**` or `src/stores/**`.
7. Shared visual decisions (colour, radius, spacing, typography) come from theme tokens, never
   inline hex values outside `src/lib/theme/**`.
8. Every interactive element MUST have an `accessibilityLabel` when its visible text is ambiguous,
   and MUST meet a 48dp touch target.
9. Lists MUST render with `FlatList`/`FlashList`-style virtualization and a stable `keyExtractor`.

## 3. Naming

| Kind | Convention | Example |
|---|---|---|
| Files (code) | `kebab-case` | `format-selector.ts` |
| React components | `PascalCase` file, `PascalCase` export | `VideoCard.tsx` |
| Hooks | `use` prefix, `camelCase` | `useDownloadQueue` |
| Types/interfaces | `PascalCase`, no `I`/`T` prefix | `DownloadJob` |
| Constants | `SCREAMING_SNAKE_CASE` | `MAX_CONCURRENT_DOWNLOADS` |
| DB tables/columns | `snake_case` | `download_jobs.source_url` |
| TS mirror of DB row | `camelCase`, mapped in the repository | `sourceUrl` |
| Zod schemas | `<name>Schema` | `downloadJobSchema` |
| Android resources | `snake_case` | `ic_notification_download` |
| Kotlin classes | `PascalCase`; module functions verb-first | `DownloadWorker.start` |
| Routes | lowercase, Expo Router conventions | `(tabs)/saved.tsx` |

## 4. File organisation

1. Follow the layout in `AGENTS.md` §3. New top-level folders require justification in review.
2. Import direction is one-way: `app` → `components`/`features` → `lib`/`stores`/`types`.
   `lib` MUST NOT import from `components` or `app`.
3. No circular imports. `import/no-cycle` is enforced by ESLint.
4. Barrel files (`index.ts`) are allowed only at folder boundaries that form a public API
   (`src/lib/database/index.ts`), never inside `components/ui/**`.
5. Tests live next to the code (`format-selector.test.ts`) unless they are integration tests, which
   live in `__tests__/` or `android/app/src/androidTest/`.

## 5. Native module boundaries

1. All yt-dlp/Chaquopy/FFmpeg access MUST go through `modules/clipmate-downloader`.
2. Only `src/features/downloader/native/**` MAY import the native module. Nothing else, and
   especially no screen, MAY import it.
3. Every native return value and event payload MUST be parsed by a Zod schema in
   `src/features/downloader/native/schemas.ts` before it reaches app state.
4. Errors crossing the boundary MUST be `{ code: DownloadErrorCode; message: string; retryable: boolean }`.
   No raw exception text, stack trace, URL or cookie reaches the UI.
5. Native calls MUST NOT block the JS thread; long work runs on a native background thread and
   reports through events.
6. The Kotlin module MUST NOT expose Python objects, eval helpers or arbitrary command execution to
   JavaScript. Fixed, named operations only.
7. Process arguments MUST be built as arrays, never string-concatenated shell commands. Untrusted
   input MUST NOT be interpolated into a command.
8. A native change MUST update `docs/ANDROID_INTEGRATION.md` and ship a test that exercises it.

## 6. State management

1. Zustand owns UI state and live mirrors: active progress, filters, selections, toast/sheet state.
2. Zustand MUST NOT become the source of truth for settings or history. SQLite is.
3. Stores are split by concern (`useSettingsStore`, `useDownloadStore`) and MUST expose actions,
   not raw setters, for anything with an invariant.
4. Components MUST subscribe to the smallest slice (`useStore(s => s.field)`), never the whole store.
5. Progress updates MUST be throttled (≤ 4 Hz to the UI, ≤ 1 Hz written to SQLite). Per-byte state
   updates are a defect.
6. Derived values MUST be computed with selectors, not stored twice.
7. Settings writes are optimistic in the store and persisted immediately; a failed persist MUST
   surface an error and revert.

## 7. Database access

1. All SQL lives in `src/lib/database/**`. No other folder imports `expo-sqlite`.
2. Queries MUST be parameterized. String-concatenated SQL is a defect.
3. Schema changes MUST ship as a numbered migration with a rollback note and a test. Never edit a
   shipped migration.
4. `PRAGMA foreign_keys = ON` and WAL mode MUST be enabled at open.
5. Timestamps MUST be stored as UTC epoch milliseconds (`INTEGER`), formatted at the edge.
6. Binary media MUST NOT be stored in SQLite. Only paths, URIs and metadata.
7. Repositories MUST return typed domain objects, not raw rows, and MUST be the only layer that
   maps `snake_case` to `camelCase`.
8. Deleting a history row and deleting the file are separate operations; the API MUST make that
   explicit and both must be tested.
9. A job MAY only transition to `COMPLETED` after the final file exists at its published URI and
   has been verified (size > 0, readable). Otherwise it is `FAILED` with a code.
10. Long-running queries MUST NOT run on a render path; use async APIs and loading states.

## 8. Error handling

1. Every failure has a structured code from a single `DownloadErrorCode` union
   (e.g. `UNSUPPORTED_URL`, `EXTRACT_FAILED`, `NO_FORMAT_BELOW_CEILING`, `NETWORK_UNAVAILABLE`,
   `DISK_FULL`, `MERGE_FAILED`, `CANCELLED`, `PERMISSION_DENIED`, `UNKNOWN`).
2. Map codes to user copy in one place (`src/features/downloader/errors.ts`). Message content MUST
   be actionable and MUST NOT leak internal detail.
3. `catch` MUST handle or rethrow with context. Empty catch blocks are a defect.
4. Never swallow a native failure to make a test pass.
5. User-facing alerts are reserved for decisions and destructive confirmations. Recoverable download
   failures render inline on the job card.

## 9. Performance

1. Video lists MUST be virtualized. Thumbnails MUST be sized for their display box and cached.
2. Downloads stream to disk. Buffering an entire video in JS or Kotlin memory is a defect.
3. No expensive work during render: sort/filter/format via memoized selectors.
4. Re-render scope MUST be verified for progress-heavy screens (job card updates only its own card).
5. Database writes MUST be batched/throttled; no transaction per progress tick.
6. FFmpeg MUST use stream copy for merge. Re-encoding requires an ADR plus a measured justification.
7. Release builds are the only performance-valid builds for claims about speed or memory.

## 10. Accessibility

1. Minimum 48×48dp touch targets and 8dp spacing between adjacent targets.
2. Text MUST follow system font scaling; no fixed heights that clip at 200% scale.
3. Colour pairs MUST meet WCAG AA (4.5:1 body, 3:1 large) in all four theme modes.
4. Progress MUST be exposed to assistive tech as a value, not only a visual bar.
5. Every icon-only button needs a label; decorative icons are marked inaccessible.
6. Motion MUST respect "remove animations" and never be the only signal of state change.
7. Dialogs/sheets MUST trap focus appropriately and announce when opened.

## 11. Security and privacy

1. Validate URLs allowlist-first: scheme `https`, host matched against supported platforms.
   Reject `javascript:`, `file:`, `content:`, credentials in URL, and unexpected ports.
2. Never log full URLs, cookies, tokens or file contents. Device-local diagnostics may log the
   platform and error code.
3. No analytics, crash-reporting or telemetry SDK that transmits user data without an ADR.
4. Request the minimum permission at the moment of use. Notification permission on first download
   intent, never at launch.
5. Temporary files live in app-private storage and MUST be cleaned on cancel, failure and start-up
   reconciliation.
6. Secrets MUST NOT enter the repository. Keystores are git-ignored; CI uses secrets.
7. Dependencies are reviewed for maintenance status, licence and advisories before adding. Bundled
   native binaries (FFmpeg, Python wheels) and their licences MUST be documented in
   `docs/ANDROID_INTEGRATION.md`.

## 12. Git and commits

1. Conventional Commits: `<type>(<scope>): <subject ≤ 72 chars>`.
   Types: `feat fix chore docs test refactor perf build ci revert`.
2. Subject is imperative mood, lowercase, no trailing period. `WIP`, `fix stuff`, `updates` are
   rejected.
3. Every commit MUST build and pass lint/typecheck on its own. No knowingly broken intermediate
   commit on `develop` or `main`.
4. One commit = one logical change. Mixed refactor + feature MUST be split.
5. Commit bodies explain **why** and note migration/rollback impact when relevant.
6. Branch per phase or concern from `develop`: `feat/`, `fix/`, `chore/`, `docs/`, `test/`.
   Merge back with `--no-ff`, then delete the branch.
7. `main` receives only phase milestones and release hardening; tag them `vX.Y.Z`.
8. Never commit: `node_modules`, build output, keystores, `.env`, database files, or downloaded
   media fixtures.
9. Generated or vendored code MUST be identified as such in the commit message.

## 13. Testing

1. New logic in `src/features/**` or `src/lib/**` ships with unit tests in the same commit.
2. Bug fixes ship with a test that fails before the fix.
3. Tests MUST NOT hit the network. Fixtures are recorded responses or synthetic format lists.
4. No test may depend on execution order or shared mutable state.
5. Coverage is a signal, not a target: URL validation, format selection and error mapping require
   near-complete branch coverage.
6. A UI flow is "done" only after being exercised on a real device, not just in tests.

## 14. Documentation

1. Behaviour, architecture, schema, dependency and build changes update the matching doc in the same
   commit (`AGENTS.md` §8).
2. Every non-obvious trade-off gets an ADR (context, decision, alternatives, consequences).
3. Docs MUST describe the code as it is, not as it is planned. Unimplemented items are labelled
   **Planned**.
4. Commands in docs MUST be copy-pasteable and current.

## 15. Dependencies and stack

1. Expo-managed packages install with `npx expo install` so versions match the SDK.
2. `package-lock.json` is committed. `npm install --no-save` MUST NOT change the lockfile casually.
3. A new dependency needs: a reason, a maintenance check, a licence check, and a note in
   `docs/TECH_STACK.md`. Prefer the platform or an existing dependency first.
4. Replacing a stack element from `AGENTS.md` §2 requires an ADR before the code lands.
5. Native binaries and ABIs are measured, not assumed: report APK size impact before adding one.
