// Build settings: how Vite turns the source into the finished app, and how tests run.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    preact(),
    // Makes the site installable on a phone home screen and usable offline.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg'],
      // Name, colours and icon the phone shows for the installed app.
      manifest: {
        name: 'Hakka',
        short_name: 'Hakka',
        description: 'Track a stuck government benefit through RTI and appeals.',
        lang: 'mr',
        display: 'standalone',
        start_url: '/',
        background_color: '#ffffff',
        theme_color: '#0b5cad',
        icons: [{ src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      // Hand-written worker (src/sw.ts): workbox's generated worker breaks on the apostrophe in this machine's path.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // File types saved on the phone for offline use. rules.json is left out: src/sw.ts handles it separately.
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,webmanifest}'] },
    }),
  ],
  // Tests run in a simulated browser (jsdom), with test() and expect() available without imports.
  test: { environment: 'jsdom', globals: true },
} as any);
