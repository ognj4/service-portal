// Spec filters on the category page: fields marked "Use for filtering".
// Numbers filter by range (from–to), list options by checkboxes, yes/no by a single checkbox.
// Text fields are not filtered (values are free-form and inconsistent).
// URL: ?snaga.min=1000&snaga.max=2000&motor=2-taktni&motor=4-taktni&elektricni_start=yes
// Pure functions (no database), so they are easy to test.
import type { AttributeDataType } from "@/generated/prisma/enums";

export type FilterDefinition = {
  id: string;
  key: string;
  label: string;
  dataType: AttributeDataType;
  unit: string | null;
  options: string[];
};

export type FilterValue = {
  productModelId: string;
  attributeDefinitionId: string;
  valueText: string | null;
  valueNumber: number | null;
  valueBoolean: boolean | null;
};

export type Selection =
  | { type: "range"; min?: number; max?: number }
  | { type: "options"; values: string[] }
  | { type: "yes" };

type Params = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

function parseNumber(raw: string | string[] | undefined): number | undefined {
  const input = all(raw)[0]?.trim().replace(",", ".");
  if (!input) return undefined;
  const number = Number(input);
  return Number.isFinite(number) ? number : undefined;
}

/** URL parameter names for one spec field. */
export const paramNames = (key: string) => ({ value: key, min: `${key}.min`, max: `${key}.max` });

/** Fields that can be filtered: no text fields and no repeated keys (first one wins). */
export function filterableDefinitions<D extends FilterDefinition>(definitions: D[]): D[] {
  const seen = new Set<string>();
  return definitions.filter((d) => {
    if (d.dataType === "TEXT" || seen.has(d.key)) return false;
    seen.add(d.key);
    return true;
  });
}

/** Selected filters from the URL, by field ID. Unknown or invalid values are ignored. */
export function parseSpecFilters(definitions: FilterDefinition[], params: Params): Map<string, Selection> {
  const selections = new Map<string, Selection>();
  for (const d of definitions) {
    const names = paramNames(d.key);
    switch (d.dataType) {
      case "NUMBER": {
        let min = parseNumber(params[names.min]);
        let max = parseNumber(params[names.max]);
        if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
        if (min !== undefined || max !== undefined) selections.set(d.id, { type: "range", min, max });
        break;
      }
      case "SELECT": {
        const values = [...new Set(all(params[names.value]).map((v) => v.trim()))].filter((v) => d.options.includes(v));
        if (values.length > 0) selections.set(d.id, { type: "options", values });
        break;
      }
      case "BOOLEAN":
        if (all(params[names.value]).includes("yes")) selections.set(d.id, { type: "yes" });
        break;
    }
  }
  return selections;
}

function matches(selection: Selection, value: FilterValue | undefined): boolean {
  if (!value) return false;
  switch (selection.type) {
    case "range": {
      const n = value.valueNumber;
      if (n === null) return false;
      return (selection.min === undefined || n >= selection.min) && (selection.max === undefined || n <= selection.max);
    }
    case "options":
      return value.valueText !== null && selection.values.includes(value.valueText);
    case "yes":
      return value.valueBoolean === true;
  }
}

export type Facet =
  | { definition: FilterDefinition; type: "range"; bounds: { min: number; max: number }; min?: number; max?: number }
  | { definition: FilterDefinition; type: "options"; options: { value: string; count: number; checked: boolean }[] }
  | { definition: FilterDefinition; type: "yes"; count: number; checked: boolean };

/**
 * Devices that match the selected filters, and the filter options to show.
 * Number next to an option: how many devices would be left if that option were checked,
 * together with the other selected filters (without other options of the same field).
 * A field that no device has filled in is not shown.
 */
export function applySpecFilters(
  definitions: FilterDefinition[],
  values: FilterValue[],
  productIds: string[],
  selections: Map<string, Selection>,
): { matching: Set<string>; facets: Facet[] } {
  const byProduct = new Map<string, Map<string, FilterValue>>();
  for (const v of values) {
    let map = byProduct.get(v.productModelId);
    if (!map) byProduct.set(v.productModelId, (map = new Map()));
    map.set(v.attributeDefinitionId, v);
  }
  const valueOf = (productId: string, definitionId: string) => byProduct.get(productId)?.get(definitionId);

  // Devices that pass all filters except the given field.
  const passing = (except?: string) =>
    productIds.filter((pid) =>
      [...selections].every(([did, selection]) => did === except || matches(selection, valueOf(pid, did))),
    );

  const matching = new Set(passing());
  const facets: Facet[] = [];

  for (const d of definitions) {
    const filled = productIds.map((pid) => valueOf(pid, d.id)).filter((v) => v !== undefined);
    const selection = selections.get(d.id);
    const others = passing(d.id);

    if (d.dataType === "NUMBER") {
      const numbers = filled.map((v) => v.valueNumber).filter((n) => n !== null);
      if (numbers.length === 0 && !selection) continue;
      const range = selection?.type === "range" ? selection : undefined;
      facets.push({
        definition: d,
        type: "range",
        bounds: { min: Math.min(...numbers), max: Math.max(...numbers) },
        min: range?.min,
        max: range?.max,
      });
    } else if (d.dataType === "SELECT") {
      const checked = selection?.type === "options" ? selection.values : [];
      const present = new Set(filled.map((v) => v.valueText));
      const options = d.options
        .filter((o) => present.has(o) || checked.includes(o))
        .map((o) => ({
          value: o,
          count: others.filter((pid) => valueOf(pid, d.id)?.valueText === o).length,
          checked: checked.includes(o),
        }));
      if (options.length > 0) facets.push({ definition: d, type: "options", options });
    } else if (d.dataType === "BOOLEAN") {
      const anyYes = filled.some((v) => v.valueBoolean === true);
      if (!anyYes && !selection) continue;
      facets.push({
        definition: d,
        type: "yes",
        count: others.filter((pid) => valueOf(pid, d.id)?.valueBoolean === true).length,
        checked: selection?.type === "yes",
      });
    }
  }

  return { matching, facets };
}
