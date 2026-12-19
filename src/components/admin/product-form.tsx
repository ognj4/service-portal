"use client";
// Device form. Categories depend on the chosen brand: when you change the brand,
// the category list changes right away (the only part of the form with state in the browser).
import { useActionState, useState } from "react";
import Link from "next/link";
import { saveProduct } from "@/app/[lang]/admin/products/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { LIFECYCLE_LABELS, PRODUCT_TRANSLATED } from "@/lib/catalog/product";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { Plus } from "lucide-react";

export type CategoryOption = { id: string; brandId: string; label: string; depth: number };

type Initial = {
  id?: string;
  brandId?: string;
  name?: string;
  modelDesignation?: string;
  articleNumber?: string;
  description?: string | null;
  oemDesignation?: string | null;
  oemManufacturer?: string | null;
  ean?: string | null;
  lifecycleStatus?: string;
  categoryIds?: string[];
  primaryCategoryId?: string | null;
  [translation: string]: unknown;
};

const inputClass =
  "w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

type Props = {
  initial?: Initial;
  brands: { id: string; label: string }[];
  categories: CategoryOption[];
};

type State = FormState & { attempt?: number };

export function ProductForm(props: Props) {
  // After a submit React resets the fields to their starting values. So after every server
  // response we rebuild the fields (key={attempt}) with what the admin sent.
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await saveProduct(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  return (
    <form action={action} className="grid gap-6">
      <ProductFields key={state.attempt ?? 0} {...props} state={state} pending={pending} />
    </form>
  );
}

function ProductFields({
  initial = {},
  brands,
  categories,
  state,
  pending,
}: Props & { state: State; pending: boolean }) {
  const t = useT();
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(PRODUCT_TRANSLATED, initial),
    brandId: initial.brandId ?? "",
    name: initial.name ?? "",
    modelDesignation: initial.modelDesignation ?? "",
    articleNumber: initial.articleNumber ?? "",
    description: initial.description ?? "",
    oemDesignation: initial.oemDesignation ?? "",
    oemManufacturer: initial.oemManufacturer ?? "",
    ean: initial.ean ?? "",
    lifecycleStatus: initial.lifecycleStatus ?? "ACTIVE",
    categoryIds: (initial.categoryIds ?? []).join(","),
    primaryCategoryId: initial.primaryCategoryId ?? "",
  };

  const [brandId, setBrandId] = useState(values.brandId);
  const [selected, setSelected] = useState<string[]>(values.categoryIds ? values.categoryIds.split(",") : []);
  const [primary, setPrimary] = useState(values.primaryCategoryId);

  const brandCategories = categories.filter((c) => c.brandId === brandId);

  function toggle(id: string, checked: boolean) {
    const next = checked ? [...selected, id] : selected.filter((s) => s !== id);
    setSelected(next);
    // The first chosen category becomes the main one; if you uncheck the main one, the next one becomes main.
    if (checked && !primary) setPrimary(id);
    if (!checked && primary === id) setPrimary(next[0] ?? "");
  }

  return (
    <>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <Panel title={t("Details")}>
          <FormField name="name" label={t("Name")} defaultValue={values.name} errors={errors.name} required autoFocus={!initial.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              name="modelDesignation"
              label={t("Model designation")}
              defaultValue={values.modelDesignation}
              errors={errors.modelDesignation}
              required
            />
            <FormField
              name="articleNumber"
              label={t("Article number")}
              defaultValue={values.articleNumber}
              errors={errors.articleNumber}
              required
            />
            <FormField
              name="oemDesignation"
              label={t("OEM designation (optional)")}
              defaultValue={values.oemDesignation}
              errors={errors.oemDesignation}
            />
            <FormField
              name="oemManufacturer"
              label={t("OEM manufacturer (optional)")}
              defaultValue={values.oemManufacturer}
              errors={errors.oemManufacturer}
            />
            <FormField
              name="ean"
              label={t("EAN (optional)")}
              inputMode="numeric"
              defaultValue={values.ean}
              errors={errors.ean}
            />
            <div className="grid gap-2">
              <Label htmlFor="lifecycleStatus">{t("Lifecycle")}</Label>
              <select
                id="lifecycleStatus"
                name="lifecycleStatus"
                defaultValue={values.lifecycleStatus}
                className={`h-9 ${inputClass}`}
              >
                {Object.entries(LIFECYCLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="description">{t("Description (optional)")}</Label>
            <textarea
              id="description"
              name="description"
              rows={4}
              defaultValue={values.description ?? ""}
              aria-invalid={errors.description ? true : undefined}
              className={`py-2 ${inputClass}`}
            />
            {errors.description && <p className="text-sm text-destructive">{errors.description.map((e) => t.raw(e)).join(" ")}</p>}
          </div>

        </Panel>
        <Panel title={t("Brand and categories")}>
          <div className="grid gap-2">
            <Label htmlFor="brandId">{t("Brand")}</Label>
            <select
              id="brandId"
              name="brandId"
              defaultValue={values.brandId}
              onChange={(event) => {
                setBrandId(event.target.value);
                setSelected([]);
                setPrimary("");
              }}
              aria-invalid={errors.brandId ? true : undefined}
              className={`h-9 ${inputClass}`}
              required
            >
              <option value="" disabled>
                {t("Select a brand")}
              </option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.label}
                </option>
              ))}
            </select>
            {errors.brandId && <p className="text-sm text-destructive">{errors.brandId.map((e) => t.raw(e)).join(" ")}</p>}
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t("Categories")}</legend>
            {!brandId ? (
              <p className="text-sm text-muted-foreground">{t("Select a brand first.")}</p>
            ) : brandCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("This brand has no categories yet.")}{" "}
                <Link href="/admin/categories" className="underline underline-offset-4">
                  {t("Add categories")}
                </Link>
              </p>
            ) : (
              <div className="grid max-h-96 gap-1 overflow-y-auto rounded-md border p-2">
                {brandCategories.map((category) => {
                  const checked = selected.includes(category.id);
                  return (
                    <div
                      key={category.id}
                      className="flex items-center justify-between gap-4 rounded px-2 py-1 hover:bg-muted/50"
                      style={{ paddingLeft: `${0.5 + category.depth * 1.25}rem` }}
                    >
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="categoryIds"
                          value={category.id}
                          checked={checked}
                          onChange={(event) => toggle(category.id, event.target.checked)}
                        />
                        {category.label}
                      </label>
                      {checked && (
                        <label className="flex items-center gap-1 text-xs text-muted-foreground">
                          <input
                            type="radio"
                            name="primaryCategoryId"
                            value={category.id}
                            checked={primary === category.id}
                            onChange={() => setPrimary(category.id)}
                          />
                          {t("Main")}
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {t("A product can be in several categories. The main one sets its path, e.g. Villager › Garden tools › Cultivators.")}
            </p>
            {errors.categoryIds && <p className="text-sm text-destructive">{errors.categoryIds.map((e) => t.raw(e)).join(" ")}</p>}
          </fieldset>

        </Panel>
      </div>

      <TranslationFields
        fields={[
          { name: "name", label: "Name", maxLength: 200 },
          { name: "description", label: "Description", rows: 4 },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} cancelHref={initial.id ? `/admin/products/${initial.id}` : "/admin/products"}>
        {!initial.id && (
          <Button type="submit" name="next" value="new" variant="outline" disabled={pending}>
            <Plus aria-hidden />
            {t("Save & add next")}
          </Button>
        )}
      </FormActions>
    </>
  );
}
