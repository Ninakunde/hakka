/** Unique, root-relative URLs to precache. cache.addAll() rejects duplicate requests, which breaks install. */
export function precacheList(manifest: { url: string }[]): string[] {
  return [...new Set(['/', ...manifest.map((e) => '/' + e.url.replace(/^\//, ''))])];
}

/** Cache name that changes whenever any precached file changes, so the activate step deletes stale copies. */
export function cacheName(manifest: { url: string; revision: string | null }[]): string {
  const key = manifest.map((e) => `${e.url}@${e.revision ?? ''}`).sort().join('|');
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0;
  return `hakka-shell-${h.toString(36)}`;
}
