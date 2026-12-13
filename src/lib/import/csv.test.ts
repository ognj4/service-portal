import { describe, expect, it } from "vitest";
import { decodeText, detectDelimiter, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads semicolon files with quotes, new lines and BOM", () => {
    const text = '﻿Part number;Name\r\n0012;"Screw; M6"\r\n"A-1";"Line ""one""\nline two"\n';
    expect(parseCsv(text)).toEqual([
      ["Part number", "Name"],
      ["0012", "Screw; M6"],
      ["A-1", 'Line "one"\nline two'],
    ]);
  });

  it("detects the delimiter from the first line", () => {
    expect(detectDelimiter("a,b,c\n1;2")).toBe(",");
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a\tb")).toBe("\t");
  });
});

describe("decodeText", () => {
  it("falls back to Windows-1250 for old Excel files", () => {
    expect(decodeText(new Uint8Array([0x8a, 0x69, 0x66, 0x72, 0x61]))).toBe("Šifra");
    expect(decodeText(new TextEncoder().encode("Šifra"))).toBe("Šifra");
  });
});
