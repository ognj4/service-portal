// Display order (brands, categories, devices in a category): move an item one place up or down.
// Pure function: after the move every item in the group gets 0, 1, 2... with no gaps or duplicates.

export type MoveDirection = "up" | "down";

/** New order of IDs, or null if nothing moves (already first/last or not found). */
export function moveInList(ids: string[], id: string, direction: MoveDirection): string[] | null {
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Only the items whose position changes: [id, new sortOrder]. */
export function orderUpdates(items: { id: string; sortOrder: number }[], ids: string[]): [string, number][] {
  const current = new Map(items.map((i) => [i.id, i.sortOrder]));
  return ids.flatMap((id, index) => (current.get(id) === index ? [] : [[id, index] as [string, number]]));
}

/** Same order as on the public side: by sortOrder, then by name. */
export function byOrderThenName(a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
}
