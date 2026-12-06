/**
 * Downscale an image client-side before upload to cut bandwidth and AI cost.
 * With `aspect`, center-crop to fit that range of width/height first (e.g. Instagram's 4:5 to 1.91:1).
 */
export async function resizeImage(
  file: Blob,
  maxDim = 1600,
  quality = 0.85,
  aspect?: { min: number; max: number },
): Promise<Blob> {
  const bitmap = await createImageBitmap(await decodable(file), { imageOrientation: "from-image" });
  let [sw, sh] = [bitmap.width, bitmap.height];
  if (aspect) {
    const ratio = sw / sh;
    if (ratio < aspect.min) sh = Math.round(sw / aspect.min);
    else if (ratio > aspect.max) sw = Math.round(sh * aspect.max);
  }
  const [sx, sy] = [(bitmap.width - sw) / 2, (bitmap.height - sh) / 2];
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("resize failed"))), "image/jpeg", quality),
  );
}

const looksHeic = (file: Blob) =>
  /image\/hei[cf]/i.test(file.type) || ("name" in file && /\.hei[cf]$/i.test(String(file.name)));

/**
 * iPhone photos are often HEIC, which only Safari can decode. Convert those to JPEG in the browser
 * (heic-to is loaded only when needed). Anything the browser can already decode is returned as is.
 */
export async function decodable(file: Blob): Promise<Blob> {
  if (!looksHeic(file)) {
    try {
      (await createImageBitmap(file)).close();
      return file;
    } catch {
      /* maybe HEIC with a wrong type: try converting below */
    }
  }
  const { heicTo, isHeic } = await import("heic-to");
  if (!looksHeic(file) && !(await isHeic(file as File))) throw new Error("unsupported image");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.95 });
}
