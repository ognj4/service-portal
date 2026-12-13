"use client";
// Forma za jedno polje specifikacije (npr. "Power", broj, jedinica kW).
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { DATA_TYPE_LABELS } from "@/lib/catalog/attributes";
import type { FormState } from "@/lib/auth/validation";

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
};

const controlClass =
  "w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function AttributeDefinitionForm({
  action: serverAction,
  initial = {},
  cancelHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  const values = state.values ?? {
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
      <FormField name="label" label="Name" defaultValue={values.label} errors={errors.label} placeholder="e.g. Power" required />
      <div className="grid gap-2">
        <Label htmlFor="dataType">Type</Label>
        <select id="dataType" name="dataType" defaultValue={values.dataType} className={`h-9 ${controlClass}`}>
          {Object.entries(DATA_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {errors.dataType && <p className="text-sm text-destructive">{errors.dataType.join(" ")}</p>}
      </div>
      <div className="grid gap-1">
        <FormField name="unit" label="Unit (numbers only)" defaultValue={values.unit} errors={errors.unit} placeholder="e.g. kW, cm, kg" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="options">Options (choice from a list only)</Label>
        <textarea
          id="options"
          name="options"
          rows={4}
          defaultValue={values.options}
          placeholder={"One option per line, e.g.\n2-stroke\n4-stroke"}
          aria-invalid={errors.options ? true : undefined}
          className={`py-2 ${controlClass}`}
        />
        {errors.options && <p className="text-sm text-destructive">{errors.options.join(" ")}</p>}
      </div>
      <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="required" defaultChecked={values.required === "on"} />
          Required: every product in this category must have a value
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="filterable" defaultChecked={values.filterable === "on"} />
          Filterable: users can filter products by this field (later)
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1">
          <FormField name="key" label="Internal key (optional)" defaultValue={values.key} errors={errors.key} autoCapitalize="none" />
          <p className="text-xs text-muted-foreground">Created from the name if empty, e.g. working_width.</p>
        </div>
        <FormField
          name="sortOrder"
          label="Sort order"
          type="number"
          min={0}
          step={1}
          defaultValue={values.sortOrder}
          errors={errors.sortOrder}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button variant="outline" asChild>
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
