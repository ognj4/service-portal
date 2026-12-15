import { describe, expect, it } from "vitest";
import { codeCandidates, groupByTarget, lookupCodes, planImages, summarize, type ImageFile } from "./bulk";

const catalog = {
  products: [
    { id: "p1", articleNumber: "052345", name: "Cultivator", imageSha256: ["old"] },
    { id: "p2", articleNumber: "VTB-850", name: "Tiller", imageSha256: [] },
    { id: "p3", articleNumber: "777", name: "Mower", imageSha256: [] },
  ],
  parts: [
    { id: "d1", partNumber: "A100", name: "Belt", imageSha256: null },
    { id: "d2", partNumber: "777", name: "Same code", imageSha256: null },
    { id: "d3", partNumber: "B200", name: "Filter", imageSha256: "b200" },
  ],
};

const file = (name: string, sha256 = name, size = 1000): ImageFile => ({ name, sha256, size });

describe("codes from file names", () => {
  it("reads the code and the image number", () => {
    expect(codeCandidates("052345.jpg")).toEqual([{ code: "052345", position: 1 }]);
    expect(codeCandidates("052345_2.jpg")).toContainEqual({ code: "052345", position: 2 });
    expect(codeCandidates("052345-3.png")).toContainEqual({ code: "052345", position: 3 });
    expect(codeCandidates("052345 (4).webp")).toContainEqual({ code: "052345", position: 4 });
    expect(codeCandidates("VTB-850.jpg")).toEqual([{ code: "VTB-850", position: 1 }]);
    expect(lookupCodes(["052345_2.jpg", "052345.jpg"])).toEqual(["052345_2", "052345"]);
  });
});

describe("plan", () => {
  it("matches products first, then parts, case-insensitively", () => {
    const rows = planImages([file("052345.jpg"), file("052345_2.JPG"), file("vtb-850.jpg"), file("a100.png"), file("777.jpg")], catalog, {
      replace: false,
    });
    expect(rows.map((r) => [r.status, r.kind, r.targetId, r.position])).toEqual([
      ["ready", "product", "p1", 1],
      ["ready", "product", "p1", 2],
      ["ready", "product", "p2", 1],
      ["ready", "part", "d1", 1],
      ["ready", "product", "p3", 1],
    ]);
    expect(rows[4].message).toMatch(/same code/);
  });

  it("keeps a code that itself ends with a number", () => {
    const rows = planImages([file("VTB-850_2.jpg")], catalog, { replace: false });
    expect(rows[0]).toMatchObject({ targetId: "p2", position: 2 });
  });

  it("reports unknown codes and wrong files", () => {
    const rows = planImages([file("99999.jpg"), file("052345.gif"), file("052345.jpg", "big", 20 * 1024 * 1024)], catalog, { replace: false });
    expect(rows.map((r) => r.status)).toEqual(["error", "error", "error"]);
    expect(rows[0].message).toMatch(/99999/);
  });

  it("skips duplicates and images the product already has", () => {
    const rows = planImages([file("052345.jpg", "old"), file("052345_2.jpg", "x"), file("052345_3.jpg", "x")], catalog, { replace: false });
    expect(rows.map((r) => r.status)).toEqual(["skip", "ready", "skip"]);
    const replacing = planImages([file("052345.jpg", "old")], catalog, { replace: true });
    expect(replacing[0].status).toBe("ready");
  });

  it("uses one image per part", () => {
    const rows = planImages([file("A100_2.jpg"), file("A100.jpg"), file("B200.jpg", "b200")], catalog, { replace: false });
    expect(rows.map((r) => r.status)).toEqual(["skip", "ready", "skip"]);
    expect(rows[0].message).toMatch(/A100\.jpg/);
  });

  it("orders each product's images by number, then name", () => {
    const rows = planImages([file("052345_3.jpg"), file("052345_10.jpg"), file("052345.jpg", "a"), file("052345.png", "b")], catalog, {
      replace: false,
    });
    const order = groupByTarget(rows, "product").get("p1")!.map((r) => r.fileName);
    expect(order).toEqual(["052345.jpg", "052345.png", "052345_3.jpg", "052345_10.jpg"]);
    expect(rows[2].message).toMatch(/image 1/);
    expect(summarize(rows)).toEqual({ ready: 4, products: 1, parts: 0, skipped: 0, errors: 0 });
  });
});
