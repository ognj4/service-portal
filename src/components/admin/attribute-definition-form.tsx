"use client";
// Forma za jedno polje specifikacije (npr. "Power", broj, jedinica kW).
import { useActionState } from "react";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { DATA_TYPE_LABELS } from "@/lib/catalog/attributes";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { ATTRIBUTE_TRANSLATED } from "@/lib/catalog/attributes";

type Initial = {
  id?: string;
  label?: string;
  key?: string;
  dataType?: string;
  unit?: string | null;
  options?: string[];
  required?: boolean;
  filterable?: boolean;
  sortOrder?: number;
  [translation: string]: unknown;
};

const controlClass =
  "w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function AttributeDefinitionForm({
  action: serverAction,
  initial = {},
  cancelHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  cancelHref: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(ATTRIBUTE_TRANSLATED, initial),
    label: initial.label ?? "",
    key: initial.key ?? "",
    dataType: initial.dataType ?? "TEXT",
    unit: initial.unit ?? "",
    options: (initial.options ?? []).join("\n"),
    required: initial.required ? "on" : "",
    filterable: initial.filterable ? "on" : "",
    sortOrder: String(initial.sortOrder ?? 0),
  };

  return (
    <form action={action} className="grid max-w-xl gap-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />
      <FormField name="label" label={t("Name")} defaultValue={values.label} errors={errors.label} placeholder={t("e.g. Power")} required />
      <div className="grid gap-2">
        <Label htmlFor="dataType">{t("Type")}</Label>
        <select id="dataType" name="dataType" defaultValue={values.dataType} className={`h-9 ${controlClass}`}>
          {Object.entries(DATA_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
        {errors.dataType && <p className="text-sm text-destructive">{errors.dataType.map((e) => t.raw(e)).join(" ")}</p>}
      </div>
      <div className="grid gap-1">
        <FormField name="unit" label={t("Unit (numbers only)")} defaultValue={values.unit} errors={errors.unit} placeholder={t("e.g. kW, cm, kg")} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="options">{t("Options (choice from a list only)")}</Label>
        <textarea
          id="options"
          name="options"
          rows={4}
          defaultValue={values.options}
          placeholder={t("One option per line, e.g.\n2-stroke\n4-stroke")}
          aria-invalid={errors.options ? true : undefined}
          className={`py-2 ${controlClass}`}
        />
        {errors.options && <p className="text-sm text-destructive">{errors.options.map((e) => t.raw(e)).join(" ")}</p>}
      </div>
      <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="required" defaultChecked={values.required === "on"} />
          {t("Required: every product in this category must have a value")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="filterable" defaultChecked={values.filterable === "on"} />
          {t("Filterable: users can filter products by this field (later)")}
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1">
          <FormField name="key" label={t("Internal key (optional)")} defaultValue={values.key} errors={errors.key} autoCapitalize="none" />
          <p className="text-xs text-muted-foreground">{t("Created from the name if empty, e.g. working_width.")}</p>
        </div>
        <FormField
          name="sortOrder"
          label={t("Sort order")}
          type="number"
          min={0}
          step={1}
          defaultValue={values.sortOrder}
          errors={errors.sortOrder}
        />
      </div>
      <TranslationFields
        fields={[{ name: "label", label: "Name", maxLength: 100 }]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} cancelHref={cancelHref} />
    </form>
  );
}
