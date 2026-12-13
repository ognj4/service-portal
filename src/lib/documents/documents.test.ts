import { describe, expect, it } from "vitest";
import { checkDocument, detectDocumentType, formatBytes } from "@/lib/storage/file-type";
import {
  currentVersion,
  DocumentSchema,
  formatIssueDate,
  languageNames,
  linksForRevision,
  VersionSchema,
} from "./documents";

const bytes = (text: string) => new TextEncoder().encode(text);
const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

describe("detectDocumentType", () => {
  it("recognizes PDF by content", () => {
    expect(detectDocumentType(bytes("%PDF-1.7"), "manual.bin")?.extension).toBe("pdf");
  });

  it("accepts DOCX only with the .docx name", () => {
    expect(detectDocumentType(zip, "Manual.DOCX")?.extension).toBe("docx");
    expect(detectDocumentType(zip, "archive.zip")).toBeNull();
  });

  it("rejects other files", () => {
    expect(checkDocument("a.pdf", 10, bytes("hello"))).toMatch(/not a PDF/);
    expect(checkDocument("a.pdf", 0, bytes("%PDF-"))).toMatch(/empty/);
    expect(checkDocument("a.pdf", 60 * 1024 * 1024, bytes("%PDF-"))).toMatch(/50 MB/);
  });
});

describe("document fields", () => {
  it("parses languages and empty optional fields", () => {
    const result = DocumentSchema.parse({ title: " Manual ", typeId: "t", description: "", market: "", languages: "sr,en,sr" });
    expect(result).toEqual({ title: "Manual", typeId: "t", description: null, market: null, languages: ["sr", "en"] });
    expect(languageNames(result.languages)).toBe("English, Serbian");
  });

  it("rejects unknown languages", () => {
    expect(DocumentSchema.safeParse({ title: "M", typeId: "t", description: "", market: "", languages: "xx" }).success).toBe(false);
  });

  it("parses the issue date", () => {
    const v = VersionSchema.parse({ versionLabel: "1.0", issueDate: "2024-03-12", notes: "" });
    expect(formatIssueDate(v.issueDate)).toBe("12 Mar 2024");
    expect(VersionSchema.safeParse({ versionLabel: "1", issueDate: "2024-13-40", notes: "" }).success).toBe(false);
  });
});

describe("versions and links", () => {
  it("picks the latest version as current", () => {
    const versions = [
      { id: "a", createdAt: new Date("2024-01-01") },
      { id: "b", createdAt: new Date("2025-01-01") },
    ];
    expect(currentVersion(versions)?.id).toBe("b");
    expect(currentVersion([])).toBeUndefined();
  });

  it("shows model-wide documents and documents for the selected revision", () => {
    const links = [
      { documentId: "all", productRevisionId: null },
      { documentId: "revA", productRevisionId: "A" },
      { documentId: "revB", productRevisionId: "B" },
      { documentId: "all", productRevisionId: "A" },
    ];
    expect(linksForRevision(links, "A").map((l) => l.documentId)).toEqual(["all", "revA"]);
    expect(formatBytes(1536)).toBe("2 KB");
  });
});
