"use client";
// Spare part category form: name, parent category, order and name translations (EN, SI).
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { Plus } from "lucide-react";

type Initial = {
  id?: string;
  name?: string;
  parentId?: string | null;
  sortOrder?: number;
  nameEn?: string | null;
  nameSl?: string | null;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function PartCategoryForm({
  action: serverAction,
  initial = {},
  parentOptions,
  cancelHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  /** Possible parent categories (not itself or its children), with the full path. */
  parentOptions: { id: string; label: string }[];
  cancelHref: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(["name"] as const, initial),
    name: initial.name ?? "",
    parentId: initial.parentId ?? "",
    sortOrder: String(initial.sortOrder ?? 0),
  };

  return (
    <form action={action} className="grid gap-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />

      <Panel title={t("Details")}>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormField name="name" label={t("Name")} defaultValue={values.name} errors={errors.name} required maxLength={100} autoFocus={!initial.id} />
          <div className="grid content-start gap-2">
            <Label htmlFor="parentId">{t("Parent category")}</Label>
            <select
              id="parentId"
              name="parentId"
              defaultValue={values.parentId ?? ""}
              aria-invalid={errors.parentId ? true : undefined}
              className={selectClass}
            >
              <option value="">{t("None (top level, e.g. Petrol-powered)")}</option>
              {parentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.parentId && <p className="text-sm text-destructive">{errors.parentId.map((e) => t.raw(e)).join(" ")}</p>}
          </div>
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

      <TranslationFields fields={[{ name: "name", label: "Name", maxLength: 100 }]} values={values} errors={errors} />

      <FormActions pending={pending} cancelHref={cancelHref}>
        {!initial.id && (
          <Button type="submit" name="next" value="new" variant="outline" disabled={pending}>
            <Plus aria-hidden />
            {t("Save & add next")}
          </Button>
        )}
      </FormActions>
    </form>
  );
}
