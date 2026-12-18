// Helpers for the offline worker (src/sw.ts), kept separate so they can be tested.
/** Unique, root-relative URLs to precache. cache.addAll() rejects duplicate requests, which breaks install. */
export function precacheList(manifest: { url: string }[]): string[] {
  return [...new Set(['/', ...manifest.map((e) => '/' + e.url.replace(/^\//, ''))])];
}

/** Cache name that changes whenever any precached file changes, so the activate step deletes stale copies. */
export function cacheName(manifest: { url: string; revision: string | null }[]): string {
  const key = manifest.map((e) => `${e.url}@${e.revision ?? ''}`).sort().join('|');
  // A short hash (djb2) of the file list. It only needs to change when a file does; it is not for security.
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0;
  return `hakka-shell-${h.toString(36)}`;
}
