// Makes photos of replies smaller before they are saved.
/** Scale (w, h) down so the longest edge is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

/** Shrink a photo to save phone storage. Falls back to the original if the browser can't decode it. */
export async function compressPhoto(file: Blob, maxEdge = 1200, quality = 0.7): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const { w, h } = fitWithin(bmp.width, bmp.height, maxEdge);
    // Redraw the photo at the smaller size, then save it as a JPEG.
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    return out ?? file;
  } catch {
    return file;
  }
}
