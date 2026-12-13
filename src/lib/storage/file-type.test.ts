import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, checkImage, detectImageType } from "./file-type";

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
const pdf = new TextEncoder().encode("%PDF-1.7 ....");

describe("detectImageType", () => {
  it("prepoznaje JPG, PNG i WebP po sadržaju", () => {
    expect(detectImageType(jpg)?.extension).toBe("jpg");
    expect(detectImageType(png)?.extension).toBe("png");
    expect(detectImageType(webp)?.extension).toBe("webp");
  });
  it("PDF preimenovan u .jpg nije slika", () => {
    expect(detectImageType(pdf)).toBeNull();
    expect(checkImage("slika.jpg", pdf.length, pdf)).toMatch(/not a JPG/);
  });
  it("odbija praznu i preveliku sliku", () => {
    expect(checkImage("a.jpg", 0, jpg)).toMatch(/empty/);
    expect(checkImage("a.jpg", MAX_IMAGE_BYTES + 1, jpg)).toMatch(/10 MB/);
    expect(checkImage("a.jpg", 100, jpg)).toBeNull();
  });
});
