/// <reference types="vitest/config" />
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { splashImages } from './scripts/devices';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Vloží do index.html odkazy na spouštěcí obrazovky pro iOS (generuje `npm run gen:icons`). */
function appleSplash(): Plugin {
  return {
    name: 'apple-splash',
    transformIndexHtml() {
      return splashImages().map((img) => ({
        tag: 'link',
        attrs: { rel: 'apple-touch-startup-image', href: `./${img.file}`, media: img.media },
        injectTo: 'head' as const,
      }));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    appleSplash(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Sudoku – klasické a killer',
        short_name: 'Sudoku',
        description: 'Klasické a killer sudoku – offline, bez reklam, v češtině.',
        lang: 'cs',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f2f2f7',
        theme_color: '#f2f2f7',
        categories: ['games', 'puzzle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Vše potřebné pro hru offline (včetně workeru a banky hádanek); spouštěcí obrazovky ne –
        // iOS si je při instalaci na plochu uloží sám.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        globIgnores: ['splash/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  worker: { format: 'es' },
  server: { host: false },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
