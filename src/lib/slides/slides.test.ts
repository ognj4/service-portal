import { describe, expect, it } from "vitest";
import { HomeSlideSchema, isExternalLink, isSlideLink } from "./slides";

const base = { title: "New mower", text: "", tag: "", linkUrl: "", status: "ACTIVE", sortOrder: "0" };

describe("isSlideLink", () => {
  it("prihvata adresu na portalu i https adresu", () => {
    expect(isSlideLink("/products/abc")).toBe(true);
    expect(isSlideLink("https://villager.rs/akcija")).toBe(true);
  });

  it("odbija adresu bez protokola, // i javascript:", () => {
    expect(isSlideLink("villager.rs")).toBe(false);
    expect(isSlideLink("//evil.example")).toBe(false);
    expect(isSlideLink("javascript:alert(1)")).toBe(false);
  });
});

describe("isExternalLink", () => {
  it("razlikuje adresu na portalu od spoljne", () => {
    expect(isExternalLink("/parts")).toBe(false);
    expect(isExternalLink("https://example.com")).toBe(true);
  });
});

describe("HomeSlideSchema", () => {
  it("prazna polja postaju null", () => {
    const data = HomeSlideSchema.parse(base);
    expect(data).toMatchObject({ title: "New mower", text: null, tag: null, linkUrl: null, sortOrder: 0 });
  });

  it("traži naslov i ispravan link", () => {
    const result = HomeSlideSchema.safeParse({ ...base, title: " ", linkUrl: "www.example.com" });
    expect(result.success).toBe(false);
    const fields = result.success ? [] : result.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["title", "linkUrl"]));
  });
});
