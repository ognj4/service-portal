import { describe, expect, test } from "vitest";
import { sanitizeSvg, svgPositions } from "./svg";
import { mappingReport } from "./positions";

const RAW = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">
  <script>alert(2)</script>
  <style>.a{fill:red;background:url(http://evil.example/x)}</style>
  <a href="javascript:alert(3)"><text x="10" y="10">12</text></a>
  <g id="pos-3a"><circle r="3"/><text>3a</text></g>
  <text data-position="7" x="1">seven</text>
  <text>Engine</text>
  <foreignObject><div>x</div></foreignObject>
  <image href="http://evil.example/i.png"/>
  <path d="M0 0L10 10"/>
</svg>`;

describe("sanitizeSvg", () => {
  const clean = sanitizeSvg(RAW)!;

  test("keeps the drawing", () => {
    expect(clean.startsWith("<svg")).toBe(true);
    expect(clean).toContain('viewBox="0 0 100 100"');
    expect(clean).toContain("<path");
  });

  test("removes scripts, handlers, links and outside resources", () => {
    expect(clean).not.toMatch(/script|onload|javascript|foreignObject|evil\.example/i);
  });

  test("rejects files that are not SVG", () => {
    expect(sanitizeSvg("hello")).toBeNull();
  });

  test("finds positions by text, id and data-position", () => {
    expect(svgPositions(clean).sort()).toEqual(["12", "3a", "7"]);
  });
});

describe("mappingReport", () => {
  test("lists table positions missing on the drawing and drawing numbers without a part", () => {
    expect(mappingReport(["1", "2", "10"], ["1", "3A", null, "10", " "])).toEqual({ missing: ["3a"], unused: ["2"] });
  });
});
