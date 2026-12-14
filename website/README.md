# ClipMate product website

Static marketing site for ClipMate, built with Astro, TypeScript and Tailwind CSS.
It lives beside the app and is excluded from the app's TypeScript, ESLint, Jest and Metro
configuration.

## Local development

```bash
cd website
npm install
npm run dev
```

Astro prints the local URL (usually `http://localhost:4321/ClipMate/`). Production build and
preview:

```bash
npm run build
npm run preview
```

Type-check the `.astro` and `.ts` files:

```bash
npm run check
```

## Deployment (GitHub Pages)

The site is configured for `https://shuraihx64.github.io/ClipMate/`, so `astro.config.mjs` uses
`base: '/ClipMate'`. If the repository is renamed, change `site` and `base` there.

1. Push the branch and merge it into `main` (or run the workflow manually from any branch:
   **Actions → Deploy website → Run workflow**).
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The workflow `Deploy website` installs, builds and publishes `website/dist`. The deployment URL
   appears in the workflow run and under **Settings → Pages**.

The workflow also runs on `workflow_dispatch`, which is the way to publish a preview from a
non-`main` branch before the change is merged.

## House rules for this site

- Facts come from `README.md`, `docs/` and the app's settings code. Do not invent ratings, download
  counts, testimonials or platform logos.
- There is no public APK yet: the hero shows **Coming soon** and **View on GitHub**, never a
  download button.
- No project licence is finalised, so the site never calls ClipMate "open source".
- Only public content the user owns or has permission to download. No DRM, login-wall, private
  content or paywall bypass. No watermark removal.
- Pointer effects are decoration. The page is fully readable and navigable without JavaScript;
  `prefers-reduced-motion` and coarse pointers switch them off.

## Structure

```text
website/
  astro.config.mjs       site URL and /ClipMate base path
  public/                app icon, favicon, robots.txt
  src/
    layouts/             document shell, metadata, theme bootstrap
    components/          header, footer, CSS phone mockup
    pages/index.astro    the single marketing page
    scripts/site.ts      theme toggle + pointer motion
    styles/global.css    colour tokens, theme fallbacks, component classes
```

The palette mirrors `src/lib/theme/tokens.ts` and `docs/UI_UX_GUIDELINES.md`. Keep the two in sync
when a token changes.
