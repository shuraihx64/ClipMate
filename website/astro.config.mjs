import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves this repository from https://shuraihx64.github.io/ClipMate/.
// `base` must stay in sync with .github/workflows/deploy-website.yml.
export default defineConfig({
  site: 'https://shuraihx64.github.io',
  base: '/ClipMate',
  output: 'static',
  trailingSlash: 'ignore',
  vite: {
    plugins: [tailwindcss()],
  },
});
