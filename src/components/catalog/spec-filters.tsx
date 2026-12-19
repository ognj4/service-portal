// Spec filters for the device list in a category (fields marked "Filterable").
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AutoSubmitCheckbox } from "@/components/catalog/auto-submit-checkbox";
import { FilterDrawer } from "@/components/catalog/filter-drawer";
import { FilterForm } from "@/components/catalog/filter-form";
import { paramNames, type Facet } from "@/lib/catalog/spec-filter";
import { getT } from "@/lib/i18n/server";
import { SlidersHorizontal, X } from "lucide-react";

const formatNumber = (n: number) => String(Math.round(n * 100) / 100);

/** `stateKey` (e.g. the query from the URL) redraws the form after a filter change, so the fields show the new state. */
export async function SpecFilters({ action, facets, active, stateKey }: { action: string; facets: Facet[]; active: number; stateKey: string }) {
  const t = await getT();
  const features = facets.filter((f) => f.type === "yes");
  const inputClass = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm";

  return (
    <FilterDrawer active={active}>
      <FilterForm key={stateKey} action={action} keepScroll className="grid gap-4 rounded-xl border bg-card p-4">
        <h2 className="hidden text-sm font-semibold lg:block">{t("Filters")}</h2>
        {facets.filter((f) => f.type !== "yes").map((facet) => {
          const d = facet.definition;
          const names = paramNames(d.key);
          const title = d.unit ? `${d.label} (${d.unit})` : d.label;
          return (
            <fieldset key={d.id} className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{title}</legend>
              {facet.type === "range" && (
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    name={names.min}
                    defaultValue={facet.min}
                    placeholder={formatNumber(facet.bounds.min)}
                    aria-label={`${title}: ${t("Minimum")}`}
                    className={inputClass}
                  />
                  <span className="text-muted-foreground" aria-hidden>
                    –
                  </span>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    name={names.max}
                    defaultValue={facet.max}
                    placeholder={formatNumber(facet.bounds.max)}
                    aria-label={`${title}: ${t("Maximum")}`}
                    className={inputClass}
                  />
                </div>
              )}
              {facet.type === "options" &&
                facet.options.map((option) => (
                  <FilterCheckbox
                    key={option.value}
                    name={names.value}
                    value={option.value}
                    label={option.value}
                    count={option.count}
                    checked={option.checked}
                  />
                ))}
            </fieldset>
          );
        })}
        {features.length > 0 && (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t("Features")}</legend>
            {features.map(
              (facet) =>
                facet.type === "yes" && (
                  <FilterCheckbox
                    key={facet.definition.id}
                    name={paramNames(facet.definition.key).value}
                    value="yes"
                    label={facet.definition.label}
                    count={facet.count}
                    checked={facet.checked}
                  />
                ),
            )}
          </fieldset>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm">
            <SlidersHorizontal aria-hidden />
            {t("Filter")}
          </Button>
          {active > 0 && (
            <Button variant="ghost" size="sm" asChild>
              <Link href={action} scroll={false}>
                <X aria-hidden />
                {t("Clear")}
              </Link>
            </Button>
          )}
        </div>
      </FilterForm>
    </FilterDrawer>
  );
}

function FilterCheckbox({ name, value, label, count, checked }: { name: string; value: string; label: string; count: number; checked: boolean }) {
  const disabled = count === 0 && !checked;
  return (
    <label className={disabled ? "flex items-center gap-2 text-sm text-muted-foreground" : "flex items-center gap-2 text-sm"}>
      <AutoSubmitCheckbox name={name} value={value} defaultChecked={checked} disabled={disabled} />
      <span className="flex-1">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
    </label>
  );
}
