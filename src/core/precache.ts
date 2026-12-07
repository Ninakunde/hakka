/** Unique, root-relative URLs to precache. cache.addAll() rejects duplicate requests, which breaks install. */
export function precacheList(manifest: { url: string }[]): string[] {
  return [...new Set(['/', ...manifest.map((e) => '/' + e.url.replace(/^\//, ''))])];
}
