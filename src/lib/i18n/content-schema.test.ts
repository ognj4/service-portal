import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RELATIONS, TRANSLATED } from "./content-schema";

// On Windows git checks out CRLF, so we normalize lines to \n before reading.
const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8").replace(/\r\n/g, "\n");
const models = new Map([...schema.matchAll(/\nmodel (\w+) \{\n([\s\S]*?)\n\}/g)].map((m) => [m[1], m[2]]));

describe("content translation schema", () => {
  it("knows every relation in prisma/schema.prisma", () => {
    const expected: Record<string, Record<string, string>> = {};
    for (const [model, body] of models) {
      for (const line of body.split("\n")) {
        const match = line.match(/^\s+(\w+)\s+(\w+)(\[\]|\?)?(\s|$)/);
        if (match && models.has(match[2])) (expected[model] ??= {})[match[1]] = match[2];
      }
    }
    expect(RELATIONS).toEqual(expected);
  });

  it("has En and Sl columns for every translated field", () => {
    for (const [model, fields] of Object.entries(TRANSLATED)) {
      const body = models.get(model) ?? "";
      for (const field of fields) {
        expect(body, `${model}.${field}En`).toMatch(new RegExp(`\\n\\s+${field}En\\s+String\\?`));
        expect(body, `${model}.${field}Sl`).toMatch(new RegExp(`\\n\\s+${field}Sl\\s+String\\?`));
      }
    }
  });
});
