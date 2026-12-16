import { describe, expect, test } from "vitest";
import { cleanSvg, sanitizeSvg, svgPositions } from "./svg";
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

  test("cleans and finds positions in one pass", () => {
    const result = cleanSvg(RAW)!;
    expect(result.svg).toBe(clean);
    expect(result.positions.sort()).toEqual(["12", "3a", "7"]);
  });

  test("keeps the drawing tools of Illustrator and Inkscape exports", () => {
    const out = sanitizeSvg(`<!-- Generator: Adobe Illustrator -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 10 10" xml:space="preserve">
  <sodipodi:namedview pagecolor="#fff"/>
  <metadata><rdf:RDF>junk</rdf:RDF></metadata>
  <style type="text/css"><![CDATA[ .st0{fill:url(#grad);} g > path{stroke:#000} ]]></style>
  <defs><linearGradient id="grad"><stop offset="0" stop-color="#fff"/></linearGradient></defs>
  <g sodipodi:role="x" transform="translate(1 1)"><path class="st0" d="M0 0h5"/></g>
  <text>A &amp; B</text>
</svg>`)!;
    expect(out).toContain("<linearGradient");
    expect(out).toContain("url(#grad)");
    expect(out).toContain('transform="translate(1 1)"');
    expect(out).toContain('xml:space="preserve"');
    expect(out).toContain("g &gt; path");
    expect(out).toContain("A &amp; B");
    expect(out).not.toMatch(/sodipodi|rdf|junk|Illustrator|DOCTYPE|xlink/i);
  });

  test("blocks tricks that hide links and scripts", () => {
    const out = sanitizeSvg(`<svg>
      <style>@import "http://evil.example/a.css"; .a{background:\\75rl(http://evil.example/b)}</style>
      <style><x>.b{background:url(http://evil.example/c)}</x></style>
      <rect fill="url(http://evil.example/d)" onclick="alert(1)"/>
      <animate attributeName="href" values="javascript:alert(1)"/>
      <set attributeName="onload" to="alert(1)"/>
      <use href="#a"/>
      <text><![CDATA[</text><script>alert(1)</script>]]></text>
    </svg>`)!;
    expect(out).not.toMatch(/url\(\s*['"]?http|@import|\\|onclick|animate|<set|<use|<script|javascript/i);
    expect(out).toContain("&lt;/text&gt;&lt;script&gt;");
  });

  test("keeps only the first svg and ignores what comes after it", () => {
    expect(sanitizeSvg(`<p>x</p><svg><circle r="1"/></svg><script>alert(1)</script><svg/>`)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"></circle></svg>',
    );
  });

  test("a text that is a number wins over positions inside it", () => {
    expect(svgPositions(`<svg><text>4<tspan id="pos-9"></tspan></text><text>Engine <tspan>5</tspan></text></svg>`).sort()).toEqual(["4"]);
    expect(svgPositions(`<svg><text>Engine <tspan id="pos-9">x</tspan></text></svg>`)).toEqual(["9"]);
  });
});

describe("mappingReport", () => {
  test("lists table positions missing on the drawing and drawing numbers without a part", () => {
    expect(mappingReport(["1", "2", "10"], ["1", "3A", null, "10", " "])).toEqual({ missing: ["3a"], unused: ["2"] });
  });
});
