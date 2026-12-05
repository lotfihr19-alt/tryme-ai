import { describe, expect, it } from "vitest";
import { paths, sniffImage, validateImage } from "./index";

const rules = { maxBytes: 1024 * 1024, minWidth: 512, minHeight: 768, allowedMime: ["image/jpeg", "image/png", "image/webp"] };

function png(w: number, h: number) {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}
function jpeg(w: number, h: number) {
  // SOI, APP0 (len 4), SOF0
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 0, 0, 0, 0]);
}

describe("image validation", () => {
  it("reads PNG and JPEG dimensions from bytes", () => {
    expect(sniffImage(png(800, 1200))).toMatchObject({ mime: "image/png", width: 800, height: 1200 });
    expect(sniffImage(jpeg(1024, 1536))).toMatchObject({ mime: "image/jpeg", width: 1024, height: 1536 });
  });

  it("accepts a large-enough photo", () => {
    const r = validateImage(png(800, 1200), rules);
    expect(r.ok).toBe(true);
  });

  it("rejects small, unknown and oversized files", () => {
    expect(validateImage(png(300, 300), rules)).toMatchObject({ ok: false, code: "too_small" });
    expect(validateImage(new TextEncoder().encode("<svg></svg>"), rules)).toMatchObject({ ok: false, code: "bad_type" });
    expect(validateImage(new Uint8Array(2 * 1024 * 1024), rules)).toMatchObject({ ok: false, code: "too_large" });
    expect(validateImage(new Uint8Array(0), rules)).toMatchObject({ ok: false, code: "empty" });
  });

  it("builds safe storage paths and blocks traversal", () => {
    expect(paths.tryonInput("m_1", "sess_1", "abc", "jpg")).toBe("m_1/sess_1/abc.jpg");
    expect(paths.tryonResult("m_1", "job_1", 0, "jpg")).toBe("m_1/job_1/0.jpg");
    expect(() => paths.tryonInput("..", "s", "f", "jpg")).toThrow();
    expect(() => paths.tryonInput("m", "a/b", "f", "jpg")).toThrow();
  });
});
