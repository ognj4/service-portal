"use client";
// Device spec entry. The fields depend on the device's categories.
import { useActionState } from "react";
import { FormActions } from "./form-actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

export type SpecField = {
  id: string;
  label: string;
  dataType: "TEXT" | "NUMBER" | "BOOLEAN" | "SELECT";
  unit: string | null;
  options: string[];
  required: boolean;
  categoryName: string;
  value: string;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function ProductSpecsForm({
  action: serverAction,
  fields,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: SpecField[];
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  const value = (field: SpecField) => state.values?.[`attr_${field.id}`] ?? field.value;

  // Grouped by the category the field comes from.
  const groups = fields.reduce<Record<string, SpecField[]>>((acc, field) => {
    (acc[field.categoryName] ??= []).push(field);
    return acc;
  }, {});

  return (
    <form action={action} className="grid gap-6">
      <FormMessage message={state.message} success={state.success} />
      {Object.entries(groups).map(([categoryName, group]) => (
        <fieldset key={categoryName} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
          <legend className="px-1 text-sm font-medium text-muted-foreground">{t("From {name}", { name: categoryName })}</legend>
          {group.map((field) => {
            const name = `attr_${field.id}`;
            const fieldErrors = errors[name];
            const label = `${field.label}${field.unit ? ` (${field.unit})` : ""}${field.required ? " *" : ""}`;
            return (
              <div key={field.id} className="grid gap-2">
                <Label htmlFor={name}>{label}</Label>
                {field.dataType === "BOOLEAN" || field.dataType === "SELECT" ? (
                  <select
                    id={name}
                    name={name}
                    defaultValue={value(field)}
                    aria-invalid={fieldErrors ? true : undefined}
                    className={selectClass}
                  >
                    <option value="">—</option>
                    {(field.dataType === "BOOLEAN" ? ["yes", "no"] : field.options).map((option) => (
                      <option key={option} value={option}>
                        {field.dataType === "BOOLEAN" ? (option === "yes" ? t("Yes") : t("No")) : option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={name}
                    name={name}
                    defaultValue={value(field)}
                    inputMode={field.dataType === "NUMBER" ? "decimal" : undefined}
                    aria-invalid={fieldErrors ? true : undefined}
                  />
                )}
                {fieldErrors && <p className="text-sm text-destructive">{fieldErrors.join(" ")}</p>}
              </div>
            );
          })}
        </fieldset>
      ))}
      <FormActions pending={pending} submitLabel={t("Save specifications")} />
    </form>
  );
}
