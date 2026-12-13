// Rad sa stablom kategorija u memoriji. Iz baze čitamo sve kategorije jednim upitom
// (ima ih najviše nekoliko stotina), pa stablo slažemo ovde. Čiste funkcije, lako se testiraju.

export type FlatCategory = {
  id: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
};

export type TreeRow<T extends FlatCategory> = T & { depth: number; path: string[] };

/**
 * Pretvara ravnu listu u redove stabla, redom kako se prikazuju:
 * roditelj, pa njegova deca (po sortOrder, pa po nazivu), pa sledeći roditelj.
 * `path` su nazivi od vrha do same kategorije, npr. ["Akumulatorski", "Bušilica"].
 */
export function flattenTree<T extends FlatCategory>(categories: T[]): TreeRow<T>[] {
  const byParent = new Map<string | null, T[]>();
  const ids = new Set(categories.map((c) => c.id));
  for (const category of categories) {
    // Ako roditelj ne postoji u listi, kategoriju prikazujemo na vrhu da ne nestane.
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
      if (visited.has(category.id)) continue; // zaštita od petlje u lošim podacima
      visited.add(category.id);
      const ownPath = [...path, category.name];
      rows.push({ ...category, depth, path: ownPath });
      walk(category.id, depth + 1, ownPath);
    }
  };
  walk(null, 0, []);
  return rows;
}

/** ID kategorije i svih njenih potomaka (dece, unuka...). */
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
 * Da li kategorija sme da dobije novog roditelja. Ne sme sama sebi, ni nekom svom potomku:
 * to bi napravilo krug i kategorija bi nestala iz stabla.
 */
export function canMoveCategory(
  categories: FlatCategory[],
  categoryId: string,
  newParentId: string | null,
): boolean {
  if (newParentId === null) return true;
  return !descendantIds(categories, categoryId).has(newParentId);
}
