import { describe, expect, it } from "vitest";
import { countryLanguage, pickMainDocument, sortDocuments } from "./main-document";

const doc = (title: string, type: string, sortOrder: number, languages: string[]) => ({
  title,
  type: { name: type, sortOrder },
  languages,
});

describe("sortDocuments", () => {
  it("orders by type order, then type name, then title", () => {
    const sorted = sortDocuments([doc("B", "Manual", 1, []), doc("Z", "Drawing", 2, []), doc("A", "Manual", 1, [])]);
    expect(sorted.map((d) => d.title)).toEqual(["A", "B", "Z"]);
  });
});

describe("pickMainDocument", () => {
  const docs = [
    doc("Service guide", "Service manual", 2, ["sr"]),
    doc("Manual EN", "User manual", 1, ["en"]),
    doc("Manual SR", "User manual", 1, ["sr", "hr"]),
  ];

  it("prefers the user's language within the most important type", () => {
    expect(pickMainDocument(docs, "sr")?.title).toBe("Manual SR");
  });

  it("falls back to English, then to the first document", () => {
    expect(pickMainDocument(docs, "de")?.title).toBe("Manual EN");
    expect(pickMainDocument([doc("Only", "User manual", 1, ["it"])], "sr")?.title).toBe("Only");
  });

  it("returns null without documents", () => {
    expect(pickMainDocument([], "sr")).toBeNull();
  });
});

describe("countryLanguage", () => {
  it("maps country codes to document languages", () => {
    expect(countryLanguage("RS")).toBe("sr");
    expect(countryLanguage("si")).toBe("sl");
    expect(countryLanguage("US")).toBeNull();
    expect(countryLanguage(null)).toBeNull();
  });
});
