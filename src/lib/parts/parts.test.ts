import { describe, expect, it } from "vitest";
import { canReplace, comparePositions, NewProductPartSchema, PartSchema, rowsForRevision } from "./parts";

describe("PartSchema", () => {
  it("normalizes part numbers and empty fields", () => {
    const part = PartSchema.parse({
      partNumber: " ab-123 ",
      name: "Spark plug",
      description: "",
      oemPartNumber: "",
      status: "ACTIVE",
      replacementPartNumber: " x-9 ",
      supersessionNote: "",
    });
    expect(part.partNumber).toBe("AB-123");
    expect(part.replacementPartNumber).toBe("X-9");
    expect(part.description).toBeNull();
  });
});

describe("NewProductPartSchema", () => {
  it("allows an empty position and requires a positive quantity", () => {
    const row = { position: "", partNumber: "a-1", name: "", quantity: "2", revisionId: "", notes: "" };
    expect(NewProductPartSchema.parse(row)).toMatchObject({ position: null, partNumber: "A-1", quantity: 2, revisionId: null });
    expect(NewProductPartSchema.safeParse({ ...row, quantity: "0" }).success).toBe(false);
  });
});

describe("rowsForRevision", () => {
  const rows = [
    { id: "all", productRevisionId: null },
    { id: "a", productRevisionId: "A" },
    { id: "b", productRevisionId: "B" },
  ];

  it("shows rows for all revisions plus the selected one", () => {
    expect(rowsForRevision(rows, "A").map((r) => r.id)).toEqual(["all", "a"]);
    expect(rowsForRevision(rows, null)).toHaveLength(3);
  });
});

describe("canReplace", () => {
  const parts = [
    { id: "a", replacedById: "b" },
    { id: "b", replacedById: "c" },
    { id: "c", replacedById: null },
    { id: "d", replacedById: null },
  ];

  it("allows a normal replacement", () => {
    expect(canReplace(parts, "c", "d")).toBe(true);
  });

  it("blocks loops", () => {
    expect(canReplace(parts, "c", "c")).toBe(false);
    expect(canReplace(parts, "c", "a")).toBe(false);
  });
});

describe("comparePositions", () => {
  it("sorts like a drawing", () => {
    expect(["10", "2", "10a", "1", "11"].sort(comparePositions)).toEqual(["1", "2", "10", "10a", "11"]);
  });
});
