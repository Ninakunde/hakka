/// <reference lib="webworker" />
// Offline support: app shell cache-first; rules snapshot network-first with cache fallback.
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] };

import { cacheName, precacheList } from './core/precache';
const manifest = self.__WB_MANIFEST;
const SHELL = cacheName(manifest);
const RULES = 'hakka-rules';
const files = precacheList(manifest);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RULES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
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
  e.respondWith(
    caches.match(e.request).then((hit) => hit ?? (e.request.mode === 'navigate' ? caches.match('/') : undefined)).then((hit) => hit ?? fetch(e.request)),
  );
});
