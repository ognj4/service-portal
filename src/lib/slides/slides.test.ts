import { describe, expect, it } from "vitest";
import { HOME_SLIDE_BODY_MAX, HomeSlideSchema, isExternalLink, isSlideLink, newsPath, newsTags } from "./slides";

const base = { title: "New mower", text: "", tag: "", body: "", linkUrl: "", status: "ACTIVE", sortOrder: "0" };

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
    expect(data).toMatchObject({ title: "New mower", text: null, tag: null, body: null, linkUrl: null, sortOrder: 0 });
  });

  it("čuva pun tekst sa redovima i odbija predugačak", () => {
    expect(HomeSlideSchema.parse({ ...base, body: " Prvi red.\n\nDrugi pasus. " }).body).toBe("Prvi red.\n\nDrugi pasus.");
    const result = HomeSlideSchema.safeParse({ ...base, body: "a".repeat(HOME_SLIDE_BODY_MAX + 1) });
    expect(result.success).toBe(false);
  });

  it("traži naslov i ispravan link", () => {
    const result = HomeSlideSchema.safeParse({ ...base, title: " ", linkUrl: "www.example.com" });
    expect(result.success).toBe(false);
    const fields = result.success ? [] : result.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["title", "linkUrl"]));
  });
});

describe("newsPath", () => {
  it("vodi na stranicu novosti", () => {
    expect(newsPath("abc")).toBe("/news/abc");
  });
});

describe("newsTags", () => {
  it("vraća svaku oznaku jednom, bez praznih", () => {
    expect(newsTags([{ tag: "NEW" }, { tag: null }, { tag: "Servis" }, { tag: "NEW" }, { tag: " " }])).toEqual(["NEW", "Servis"]);
  });
});
