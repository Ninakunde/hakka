/// <reference lib="webworker" />
// Offline support: app shell cache-first; rules snapshot network-first with cache fallback.
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] };

// The build replaces __WB_MANIFEST with the list of the app's files.
import { cacheName, precacheList } from './core/precache';
const manifest = self.__WB_MANIFEST;
// Two caches: SHELL holds the app's own files, RULES holds the latest RTI rules data.
const SHELL = cacheName(manifest);
const RULES = 'hakka-rules';
const files = precacheList(manifest);

// Install: download every app file now, so the app opens later with no connection.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(files)).then(() => self.skipWaiting()));
});

// Activate: delete caches left by older versions, then take control of open pages.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RULES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Fetch: decide where each request is answered from.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Leave other websites and non-read requests alone.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Rules: try the network first so legal data is current; use the saved copy if offline.
  if (url.pathname === '/data/rules.json') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) caches.open(RULES).then((c) => c.put(e.request, res.clone()));
          return res;
        })
        .catch(async () => (await caches.match(e.request)) ?? Response.error()),
    );
    return;
  }
  // Everything else: use the saved copy first; a page visit falls back to the home page file.
  e.respondWith(
    caches.match(e.request).then((hit) => hit ?? (e.request.mode === 'navigate' ? caches.match('/') : undefined)).then((hit) => hit ?? fetch(e.request)),
  );
});
