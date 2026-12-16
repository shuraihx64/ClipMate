import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves this repository from https://shuraihx64.github.io/clipmate/.
// `base` must stay in sync with .github/workflows/deploy-website.yml.
export default defineConfig({
  site: 'https://shuraihx64.github.io',
  base: '/clipmate',
  output: 'static',
  trailingSlash: 'ignore',
  vite: {
    plugins: [tailwindcss()],
  },
});
