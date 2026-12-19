// Working with the category tree in memory. We read all categories in one query
// (a few hundred at most) and build the tree here. Plain functions, easy to test.

export type FlatCategory = {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
};

export type TreeRow<T extends FlatCategory> = T & { depth: number; path: string[] };

/**
 * Turns a flat list into tree rows, in display order:
 * parent, then its children (by sortOrder, then name), then the next parent.
 * `path` is the names from the top to the category itself, e.g. ["Cordless", "Drill"].
 */
export function flattenTree<T extends FlatCategory>(categories: T[]): TreeRow<T>[] {
  const byParent = new Map<string | null, T[]>();
  const ids = new Set(categories.map((c) => c.id));
  for (const category of categories) {
    // If the parent isn't in the list, we show the category at the top so it doesn't disappear.
    const key = category.parentId && ids.has(category.parentId) ? category.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), category]);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }

  const rows: TreeRow<T>[] = [];
  const visited = new Set<string>();
  const walk = (parentId: string | null, depth: number, path: string[]) => {
    for (const category of byParent.get(parentId) ?? []) {
      if (visited.has(category.id)) continue; // guard against loops in bad data
      visited.add(category.id);
      const ownPath = [...path, category.name];
      rows.push({ ...category, depth, path: ownPath });
      walk(category.id, depth + 1, ownPath);
    }
  };
  walk(null, 0, []);
  return rows;
}

/** ID of a category and all its descendants (children, grandchildren...). */
export function descendantIds(categories: FlatCategory[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const category of categories) {
      if (category.parentId && result.has(category.parentId) && !result.has(category.id)) {
        result.add(category.id);
        added = true;
      }
    }
  }
  return result;
}

/**
 * Whether a category may get a new parent. Not itself, and not one of its descendants:
 * that would make a loop and the category would disappear from the tree.
 */
export function canMoveCategory(
  categories: FlatCategory[],
  categoryId: string,
  newParentId: string | null,
): boolean {
  if (newParentId === null) return true;
  return !descendantIds(categories, categoryId).has(newParentId);
}
