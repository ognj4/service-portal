"use client";
// One form for both a brand and a category: name, slug, description, order,
// and for a category also the parent. The Server Action comes in through props.
import { useActionState } from "react";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

type Values = {
  id?: string;
  name?: string;
  slug?: string;
  description?: string | null;
  sortOrder?: number;
  parentId?: string | null;
  brandId?: string | null;
  [translation: string]: unknown;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function CatalogForm({
  action: serverAction,
  initial = {},
  cancelHref,
  slugPrefix,
  parentOptions,
  brandOptions,
  translatedName = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Values;
  cancelHref: string;
  /** What the URL looks like, e.g. "/brands/". Just a hint for the admin. */
  slugPrefix: string;
  /** Category only: possible parent categories (not itself or its children). */
  parentOptions?: { id: string; label: string }[];
  /** Top-level category only: brand picker. A subcategory takes the brand from its parent. */
  brandOptions?: { id: string; label: string }[];
  /** Category: the name has translations too. Brand: only the description. */
  translatedName?: boolean;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  // After an error we show what the admin entered, not the starting values.
  const translated = translatedName ? (["name", "description"] as const) : (["description"] as const);
  const values = state.values ?? {
    ...translationValues(translated, initial),
    name: initial.name ?? "",
    slug: initial.slug ?? "",
    description: initial.description ?? "",
    sortOrder: String(initial.sortOrder ?? 0),
    parentId: initial.parentId ?? "",
    brandId: initial.brandId ?? "",
  };

  return (
    <form action={action} className="grid gap-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />

      <Panel title={t("Details")}>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormField
            name="name"
            label={t("Name")}
            defaultValue={values.name}
            errors={errors.name}
            required
            autoFocus={!initial.id}
          />
          <div className="grid gap-2">
            <FormField
              name="slug"
              label={t("Web address (slug)")}
              defaultValue={values.slug}
              errors={errors.slug}
              autoCapitalize="none"
              placeholder={t("Leave empty to create it from the name")}
            />
            <p className="text-xs text-muted-foreground">
              {t("Shown in the link, e.g.")} {slugPrefix}
              <span className="font-mono">cordless-drills</span>. {t("Changing it later breaks saved links.")}
            </p>
          </div>

          {brandOptions && (
            <div className="grid content-start gap-2">
              <Label htmlFor="brandId">{t("Brand")}</Label>
              <select
                id="brandId"
                name="brandId"
                defaultValue={values.brandId ?? ""}
                aria-invalid={errors.brandId ? true : undefined}
                className={selectClass}
              >
                <option value="">{t("Select a brand")}</option>
                {brandOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {parentOptions && (
                <p className="text-xs text-muted-foreground">
                  {t("Used for top-level categories. A subcategory always belongs to the brand of its parent.")}
                </p>
              )}
              {errors.brandId && <p className="text-sm text-destructive">{errors.brandId.map((e) => t.raw(e)).join(" ")}</p>}
            </div>
          )}

          {parentOptions && (
            <div className="grid content-start gap-2">
              <Label htmlFor="parentId">{t("Parent category")}</Label>
              <select
                id="parentId"
                name="parentId"
                defaultValue={values.parentId ?? ""}
                aria-invalid={errors.parentId ? true : undefined}
                className={selectClass}
              >
                <option value="">{t("None (top level, e.g. Power tools)")}</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.parentId && <p className="text-sm text-destructive">{errors.parentId.map((e) => t.raw(e)).join(" ")}</p>}
            </div>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="description">{t("Description")}</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={values.description ?? ""}
            aria-invalid={errors.description ? true : undefined}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.map((e) => t.raw(e)).join(" ")}</p>}
        </div>

        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <FormField
            name="sortOrder"
            label={t("Sort order")}
            type="number"
            min={0}
            step={1}
            defaultValue={values.sortOrder}
            errors={errors.sortOrder}
            className="w-32"
          />
          <p className="pb-2 text-xs text-muted-foreground">{t("Lower numbers are shown first. Equal numbers sort by name.")}</p>
        </div>
      </Panel>

      <TranslationFields
        fields={[
          ...(translatedName ? [{ name: "name", label: "Name", maxLength: 100 } as const] : []),
          { name: "description", label: "Description", rows: 3 },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} cancelHref={cancelHref} />
    </form>
  );
}
