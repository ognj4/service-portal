import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createTranslator, messagesFor } from "./translate";

const catalog = {
  "Use at most {max} characters.": ["Najviše {max} znakova.", "Največ {max} znakov."],
  "Name is required.": ["Naziv je obavezan.", "Ime je obvezno."],
  "{n} parts": {
    en: { one: "{n} part", other: "{n} parts" },
    sr: { one: "{n} deo", few: "{n} dela", other: "{n} delova" },
    sl: { one: "{n} del", two: "{n} dela", few: "{n} deli", other: "{n} delov" },
  },
} as const;

describe("translator", () => {
  const sr = createTranslator("sr", messagesFor(catalog, "sr"));
  const en = createTranslator("en", messagesFor(catalog, "en"));

  it("translates plain and plural texts", () => {
    expect(sr("Name is required." as never)).toBe("Naziv je obavezan.");
    expect(en("Name is required." as never)).toBe("Name is required.");
    expect(sr.n(3, "{n} parts" as never)).toBe("3 dela");
    expect(sr.n(7, "{n} parts" as never)).toBe("7 delova");
  });

  it("translates server texts that already have values filled in", () => {
    expect(sr.raw("Use at most 120 characters.")).toBe("Najviše 120 znakova.");
    expect(sr.raw("Name is required.")).toBe("Naziv je obavezan.");
    expect(sr.raw("Something unknown.")).toBe("Something unknown.");
    expect(en.raw("Use at most 120 characters.")).toBe("Use at most 120 characters.");
  });
});

describe("catalog files", () => {
  it("do not define the same text twice", () => {
    const dir = path.join(__dirname, "catalog");
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const file of readdirSync(dir).filter((name) => name !== "index.ts")) {
      const source = readFileSync(path.join(dir, file), "utf8");
      for (const match of source.matchAll(/^ {2}(?:"((?:[^"\\]|\\.)*)"|([A-Za-z_]\w*)):/gm)) {
        const key = match[1] ?? match[2];
        if (seen.has(key)) duplicates.push(`${key} (${seen.get(key)}, ${file})`);
        seen.set(key, file);
      }
    }
    expect(duplicates).toEqual([]);
  });
});
