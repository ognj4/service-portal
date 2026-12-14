import { describe, expect, it } from "vitest";
import { byOrderThenName, moveInList, orderUpdates } from "./ordering";

describe("moveInList", () => {
  it("swaps with the neighbour", () => {
    expect(moveInList(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveInList(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
  });

  it("does nothing at the ends or for unknown ids", () => {
    expect(moveInList(["a", "b"], "a", "up")).toBeNull();
    expect(moveInList(["a", "b"], "b", "down")).toBeNull();
    expect(moveInList(["a"], "x", "up")).toBeNull();
  });
});

describe("orderUpdates", () => {
  it("renumbers without gaps and skips unchanged rows", () => {
    const items = [
      { id: "a", sortOrder: 0 },
      { id: "b", sortOrder: 0 },
      { id: "c", sortOrder: 5 },
    ];
    expect(orderUpdates(items, ["b", "a", "c"])).toEqual([
      ["a", 1],
      ["c", 2],
    ]);
    expect(orderUpdates([{ id: "a", sortOrder: 0 }], ["a"])).toEqual([]);
  });

  it("sorts like the user side", () => {
    const list = [
      { name: "B", sortOrder: 0 },
      { name: "A", sortOrder: 1 },
      { name: "C", sortOrder: 0 },
    ];
    expect(list.sort(byOrderThenName).map((i) => i.name)).toEqual(["B", "C", "A"]);
  });
});
