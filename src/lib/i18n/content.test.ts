import { describe, expect, it } from "vitest";
import { applyTranslations, expandArgs, translated } from "./content";

describe("content translations", () => {
  it("adds translation columns to selects, also in relations", () => {
    const args = expandArgs(
      "ProductModel",
      {
        where: { id: "1" },
        select: { id: true, name: true, brand: { select: { name: true, description: true } }, categoryLinks: { include: { category: true } } },
      },
      "En",
    );
    expect(args).toEqual({
      where: { id: "1" },
      select: {
        id: true,
        name: true,
        nameEn: true,
        brand: { select: { name: true, description: true, descriptionEn: true } },
        categoryLinks: { include: { category: true } },
      },
    });
  });

  it("replaces values with translations when they are filled", () => {
    const result = applyTranslations(
      [{ name: "Kosilica", nameSl: "Kosilnica", brand: { description: "Opis", descriptionSl: "  " }, at: new Date(0) }],
      "Sl",
    );
    expect(result[0].name).toBe("Kosilnica");
    expect(result[0].brand.description).toBe("Opis");
    expect(result[0].at).toEqual(new Date(0));
  });

  it("reads one translated field", () => {
    const part = { name: "Kaiš", nameEn: "Belt", nameSl: null };
    expect(translated(part, "name", "en")).toBe("Belt");
    expect(translated(part, "name", "sl")).toBe("Kaiš");
    expect(translated(part, "name", "sr")).toBe("Kaiš");
  });
});
