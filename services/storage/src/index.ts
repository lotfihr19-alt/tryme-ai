/**
 * Storage conventions and image validation.
 * Buckets are private; files are read only through short-lived signed URLs.
 *   product-images/{store_id}/{product_id}/{uuid}.{ext}
 *   customer-photos/{owner_key}/{uuid}.{ext}   owner_key = auth uid, or "anon/{session_id}" for link visitors
 *   tryon-results/{store_id}/{job_id}/{index}.{ext}
 */
export const BUCKETS = {
  productImages: "product-images",
  customerPhotos: "customer-photos",
  tryonResults: "tryon-results",
} as const;

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";
const EXT: Record<ImageMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface ImageInfo { mime: ImageMime; width: number; height: number; bytes: number }

/** Detect type from magic bytes, never from the file name or client-sent type. */
export function sniffImage(buf: Uint8Array): ImageInfo | null {
  const bytes = buf.byteLength;
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at 16..24
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    if (bytes < 24) return null;
    return { mime: "image/png", width: be32(buf, 16), height: be32(buf, 20), bytes };
  }
  // JPEG: FF D8, scan for SOFn marker
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1]!;
      const len = (buf[i + 2]! << 8) | buf[i + 3]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: "image/jpeg", height: (buf[i + 5]! << 8) | buf[i + 6]!, width: (buf[i + 7]! << 8) | buf[i + 8]!, bytes };
      }
      i += 2 + len;
    }
    return null;
  }
  // WebP: RIFF....WEBP
  if (str(buf, 0, 4) === "RIFF" && str(buf, 8, 4) === "WEBP" && bytes >= 30) {
    const kind = str(buf, 12, 4);
    if (kind === "VP8X") return { mime: "image/webp", width: 1 + le24(buf, 24), height: 1 + le24(buf, 27), bytes };
    if (kind === "VP8 ") return { mime: "image/webp", width: le16(buf, 26) & 0x3fff, height: le16(buf, 28) & 0x3fff, bytes };
    if (kind === "VP8L") {
      const b = le32(buf, 21);
      return { mime: "image/webp", width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1, bytes };
    }
  }
  return null;
}

export interface ImageRules { maxBytes: number; minWidth: number; minHeight: number; allowedMime: readonly string[] }

export type ImageCheck = { ok: true; info: ImageInfo; ext: string } | { ok: false; code: string; message: string };

export function validateImage(buf: Uint8Array, rules: ImageRules): ImageCheck {
  if (buf.byteLength === 0) return { ok: false, code: "empty", message: "The file is empty." };
  if (buf.byteLength > rules.maxBytes) {
    return { ok: false, code: "too_large", message: `Photo is over ${Math.round(rules.maxBytes / 1048576)} MB.` };
  }
  const info = sniffImage(buf);
  if (!info || !rules.allowedMime.includes(info.mime)) {
    return { ok: false, code: "bad_type", message: "Use a JPG, PNG or WebP photo." };
  }
  if (info.width < rules.minWidth || info.height < rules.minHeight) {
    return { ok: false, code: "too_small", message: `Photo is ${info.width}×${info.height}px. Use at least ${rules.minWidth}×${rules.minHeight}px.` };
  }
  return { ok: true, info, ext: EXT[info.mime] };
}

const SAFE = /^[a-zA-Z0-9_-]+$/;
function seg(s: string) {
  if (!SAFE.test(s)) throw new Error(`Unsafe path segment: ${s}`);
  return s;
}

export const paths = {
  productImage: (storeId: string, productId: string, fileId: string, ext: string) =>
    `${seg(storeId)}/${seg(productId)}/${seg(fileId)}.${seg(ext)}`,
  customerPhoto: (ownerKey: string, fileId: string, ext: string) =>
    `${ownerKey.split("/").map(seg).join("/")}/${seg(fileId)}.${seg(ext)}`,
  tryonResult: (storeId: string, jobId: string, index: number, ext: string) =>
    `${seg(storeId)}/${seg(jobId)}/${index}.${seg(ext)}`,
};

function be32(b: Uint8Array, o: number) { return ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0; }
function le16(b: Uint8Array, o: number) { return b[o]! | (b[o + 1]! << 8); }
function le24(b: Uint8Array, o: number) { return b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16); }
function le32(b: Uint8Array, o: number) { return (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0; }
function str(b: Uint8Array, o: number, n: number) { return String.fromCharCode(...b.slice(o, o + n)); }
