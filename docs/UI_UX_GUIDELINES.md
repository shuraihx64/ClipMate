# UI / UX Guidelines

**Status:** tokens and component contracts are decided in Phase 1; screens are built in Phase 4.
This document is the source of truth for anything visual. Code must read tokens, never hex values.

---

## 1. Character

ClipMate is a utility that people use in a hurry: link in, video saved, leave. The interface should
feel **calm, dense but breathable, and unmistakably Android** — Material 3 structure with one strong
brand gesture (orange) rather than decoration everywhere.

Design principles, in priority order:

1. **The action is obvious.** One primary button on Home. It is the loudest element on screen.
2. **State is legible.** Every download shows exactly where it is and what can be done about it.
3. **Restraint with colour.** Orange means "this is the thing to press / the thing happening".
   Everything else is neutral. No gradients, no glow, no rainbow status colours.
4. **Thumbnails carry the personality.** Content imagery provides colour; chrome stays quiet.
5. **Native, not web-in-a-shell.** Android ripples, back behaviour, system font scaling, dark
   surfaces, and no iOS-isms.

## 2. Brand

| Element | Value |
|---|---|
| Name | ClipMate (capital G, never "GRABBER" in body copy) |
| Subtitle | Save videos your way. |
| Accent | `#F97316` |
| Accent pressed | `#EA580C` |
| Logo | Downward-tray/arrow mark, single colour, uses `primary` on neutral ground |

The accent is used for: primary buttons, active tab indicator and label, progress fill, selected
settings state, links in About, and the notification small icon tint where the platform allows.
It is **not** used for text on coloured backgrounds, borders of ordinary cards, or large fills.

**Launch.** Android always draws a starting window before the first app frame, so the app ships an
icon-free one: `backgroundColor` in `app.json` is the light background (`#F8FAFC`) and `dark` is the
dark background (`#111111`), and the generated `splashscreen_logo` is fully transparent. A cold
start therefore goes from the app background straight to Home with no logo flash. The branded
in-app splash (icon, wordmark, footer) is not a timed splash — it renders only while database and
settings hydration or font loading is still running, and only becomes visible if that takes longer
than 1.2 s. Do not add a fixed delay to show it.

## 3. Colour tokens

Semantic names only in components. All four themes expose the same token names, so no component
knows which theme is active.

| Token | Light | Dark | AMOLED |
|---|---|---|---|
| `background` | `#F8FAFC` | `#111111` | `#000000` |
| `surface` | `#FFFFFF` | `#1C1C1C` | `#0A0A0A` |
| `surfaceAlt` | `#F1F5F9` | `#242424` | `#141414` |
| `border` | `#E2E8F0` | `#333333` | `#292929` |
| `textPrimary` | `#0F172A` | `#F8FAFC` | `#FFFFFF` |
| `textSecondary` | `#64748B` | `#A1A1AA` | `#A1A1AA` |
| `primary` | `#F97316` | `#F97316` | `#F97316` |
| `primaryPressed` | `#EA580C` | `#EA580C` | `#EA580C` |
| `onPrimary` | `#FFFFFF` | `#0F172A` | `#0F172A` |
| `success` | `#10B981` | `#34D399` | `#34D399` |
| `warning` | `#F59E0B` | `#FBBF24` | `#FBBF24` |
| `error` | `#EF4444` | `#F87171` | `#F87171` |
| `overlay` | `rgba(15,23,42,0.45)` | `rgba(0,0,0,0.6)` | `rgba(0,0,0,0.75)` |

Rules:

- `onPrimary` flips to near-black in dark/AMOLED because white-on-orange fails contrast for small
  text; verify each pairing at 4.5:1 (`RULES.md` §10.3).
- Status colour is applied to the badge dot/label only, never to a whole card background.
- **AMOLED:** surfaces are near-black but never identical to the background for cards that need
  separation; borders do the work instead of elevation. No `#FFFFFF` large fills.
- "Follow system" maps `colorScheme` to Light or Dark. AMOLED is always explicit user choice.

## 4. Typography

System font (Roboto on Android) — no bundled display face. Weight and size carry hierarchy.

| Role | Size / line height | Weight |
|---|---|---|
| Screen title | 28 / 34 | 700 |
| Section header | 16 / 22 | 600 |
| Card title (2 lines max) | 15 / 20 | 600 |
| Body | 14 / 20 | 400 |
| Label / meta | 12 / 16 | 500 |
| Numeric progress | 13 / 18 | 600, tabular figures |

- All sizes respect `allowFontScaling`; layouts must survive 200% without clipping (cap titles with
  `maxFontSizeMultiplier={1.6}` only where a fixed box genuinely requires it).
- Titles truncate with ellipsis at 2 lines; meta rows wrap before they clip.
- Letter spacing stays default; numeric sizes use `fontVariant: ['tabular-nums']` so progress does
  not shimmy.

## 5. Spacing, radius, elevation

4pt grid: `4, 8, 12, 16, 20, 24, 32`.
Screen padding `16`. Card padding `16`. Gap between cards `12`. Section gap `24`.

Radius: `12` cards, `10` inputs and buttons, `999` pills/badges, `8` thumbnails inside cards.
Avoid mixing radii inside one card.

Elevation: light uses a soft shadow (`0 1 2 rgba(15,23,42,0.06)`) plus a border; dark/AMOLED use a
border only. No heavy Material elevation on lists — it reads dated.

## 6. Component inventory

Components are built on React Native Reusables primitives into `src/components/ui/**` (generic) and
`src/components/{home,saved,settings,downloads,shared}/**` (contextual). Each has typed props and a
documented state set.

| Component | States | Notes |
|---|---|---|
| `Button` | default, pressed, disabled, loading | variants `primary`, `secondary`, `ghost`, `destructive`; min height 48 |
| `IconButton` | default, pressed, disabled | requires `accessibilityLabel` |
| `Card` | static, pressed | surface + border + radius 12 |
| `Input` | empty, focused, filled, error, disabled | `UrlInput` composes it with Paste/Clear |
| `Badge` | neutral, platform, status | status uses dot + label, never colour alone |
| `ProgressBar` | determinate, indeterminate | accessible value = percentage |
| `Sheet` | closed, open | theme-aware, drag-to-dismiss |
| `Dialog` | closed, open | confirm destructive actions |
| `ListItem` | default, pressed, disabled, trailing chevron | settings rows and video actions |
| `Segmented` | selected, unselected | theme/quality pickers |
| `EmptyState` | — | icon + title + description + optional action |
| `ErrorState` | inline, full-screen | code-driven copy, retry slot |
| `Skeleton` | shimmer, reduced-motion static | list thumbnails only |
| `AppHeader` | with/without activity | title, subtitle, optional progress chip |
| `DownloadCard` | one per status | see §7 |
| `VideoCard` | default, pressed, missing-file | see §8 |
| `StorageCard` | loading, loaded, unavailable | sizes formatted via one helper |
| `ThemeSelector` | 4 options, selected | previews, not just names |
| `QualitySelector` | 7 options, selected | shows ceiling semantics in the subtitle |
| `Toast` | info, success, error | non-blocking; never used for download failure |

## 7. Download card anatomy

```text
┌───────────────────────────────────────────────┐
│ [thumb]  Title up to two lines           [ ⋮ ]│
│          TikTok · 1080p · 12.4 / 28.1 MB      │
│          ███████████░░░░░░░  44%              │
│          3.2 MB/s · 4s left · Downloading     │
└───────────────────────────────────────────────┘
```

- Thumbnail 56×56, radius 8, placeholder plate while extracting.
- Stage label changes with status; `FAILED` shows the mapped message plus **Retry**; `CANCELLED`
  shows **Retry** and is otherwise quiet.
- Actions: cancel (active), retry (failed/cancelled), open (completed), remove from history
  (completed, with confirm). Overflow menu holds the less common ones.
- Progress text updates at most 4×/second; the bar animates without layout thrash.
- Completed cards move to the "Recent" group and disappear from Home once acknowledged by opening
  the file or after they appear in Saved — never vanish mid-animation.

## 8. Saved list item

Thumbnail 64×96 (2:3 poster crop for TikTok, 16:9 letterboxed for Facebook), title, platform badge,
`1080p · 24.6 MB · 0:42`, date. Press opens playback; long-press opens the action sheet with
Play / Share / Open with / Copy source URL / Details / Delete.

Missing-file state: dimmed thumbnail, "File not found" label and a single **Remove** action — no
broken play button.

Deleting: confirm dialog names the video and states whether the file is removed from `Movies/ClipMate`.

## 9. Screen blueprints

**Home** — header (mark, name, subtitle, activity chip) → URL card → primary Download button → section
"Activity" with active jobs → section "Recent" → bottom bar. When nothing runs, the Download button is
still the visual anchor and the empty activity block explains the gesture in one sentence.

**Saved** — header with count → search field → filter chips (All / Facebook / TikTok) + sort menu →
list. Chips and sort sit in one horizontally scrollable row that never reflows the list.

**Settings** — sectioned list: Download, Appearance, Storage, About. Rows are single-line label +
value/current-state, chevron where a sub-screen or sheet follows. Destructive storage actions are in
the Storage section, not the overflow.

## 10. Motion

- Tab switches: platform default (no custom slide).
- Card enter/exit: 150 ms `ease-out` opacity + 8dp translate; skipped when animations are disabled.
- Progress bar: animate the fill, never the container height.
- Sheet/dialog: platform default builder.
- Haptics: light impact on Download start and successful save only; never on scroll or keystrokes.

## 11. Accessibility checklist

- Every control reachable and labelled for TalkBack; icon-only buttons always labelled.
- Progress announced as a value (`accessibilityValue={{ now, min: 0, max: 100 }}`).
- Focus returns to the initiating element when a sheet closes.
- No information conveyed by colour alone: status uses label + dot; errors use icon + text.
- Contrast verified per theme; theme previews show their own contrast honestly.
- Text scaling tested at 200% on Home, Download card and Settings.
- Touch targets ≥48dp with ≥8dp separation.
- Motion reduction respected; nothing auto-plays.

## 12. Copy rules

- Sentence case for everything except the product name.
- Buttons are verbs: Download, Retry, Cancel, Delete, Open, Copy link.
- Errors state what happened and what to do: "This video is no longer public. Check the link and try
  again." Never "Error: 403" or a stack trace.
- Empty states are calm and instructive, not cute.
- No exclamation marks. No "Oops".

## 13. Things that will get a PR rejected

- A quality/format/confirm dialog on the Home download path.
- Hardcoded hex colours in components, or per-theme branching inside a component.
- A spinner standing in for real progress.
- Orange used as a large background fill or for body text.
- Cards with shadows in AMOLED.
- Unlabelled icon buttons, or touch targets under 48dp.
- Mock video data left in the app after Phase 4.
