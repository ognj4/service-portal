// Filteri po specifikaciji na stranici kategorije: polja označena "Za filtriranje".
// Broj se filtrira opsegom (od–do), izbor sa liste kvačicama, da/ne jednom kvačicom.
// Tekst se ne filtrira (vrednosti su slobodne i neujednačene).
// Adresa: ?snaga.min=1000&snaga.max=2000&motor=2-taktni&motor=4-taktni&elektricni_start=yes
// Čiste funkcije (bez baze), da bi se lako testirale.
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

/** Imena polja u adresi za jedno polje specifikacije. */
export const paramNames = (key: string) => ({ value: key, min: `${key}.min`, max: `${key}.max` });

/** Polja koja se mogu filtrirati: bez teksta i bez ponovljenog ključa (prvo pojavljivanje važi). */
export function filterableDefinitions<D extends FilterDefinition>(definitions: D[]): D[] {
  const seen = new Set<string>();
  return definitions.filter((d) => {
    if (d.dataType === "TEXT" || seen.has(d.key)) return false;
    seen.add(d.key);
    return true;
  });
}

/** Izabrani filteri iz adrese, po ID-ju polja. Nepoznate i neispravne vrednosti se ignorišu. */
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
 * Uređaji koji odgovaraju izabranim filterima i ponuda filtera za prikaz.
 * Broj pored opcije: koliko uređaja bi ostalo kad bi se ta opcija štiklirala,
 * uz sve ostale izabrane filtere (bez ostalih opcija istog polja).
 * Polje koje nijedan uređaj nema popunjeno se ne prikazuje.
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

  // Uređaji koji prolaze sve filtere osim zadatog polja.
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
