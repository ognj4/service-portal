"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { LIFECYCLE_LABELS, PUBLISH_LABELS } from "@/lib/catalog/product";
import type { FormState } from "@/lib/auth/validation";

type Initial = {
  id?: string;
  label?: string;
  yearFrom?: number | null;
  yearTo?: number | null;
  notes?: string | null;
  sortOrder?: number;
  publishStatus?: string;
  lifecycleStatus?: string;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm";

export function RevisionForm({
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
    yearFrom: initial.yearFrom?.toString() ?? "",
    yearTo: initial.yearTo?.toString() ?? "",
    notes: initial.notes ?? "",
    sortOrder: String(initial.sortOrder ?? 0),
    publishStatus: initial.publishStatus ?? "DRAFT",
    lifecycleStatus: initial.lifecycleStatus ?? "ACTIVE",
  };

  return (
    <form action={action} className="grid max-w-xl gap-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />

      <div className="grid gap-1">
        <FormField name="label" label="Label" defaultValue={values.label} errors={errors.label} required />
        <p className="text-xs text-muted-foreground">For example &quot;A&quot;, &quot;2022+&quot; or &quot;until 2021&quot;.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="yearFrom"
          label="From year (optional)"
          inputMode="numeric"
          defaultValue={values.yearFrom}
          errors={errors.yearFrom}
        />
        <FormField
          name="yearTo"
          label="To year (optional)"
          inputMode="numeric"
          defaultValue={values.yearTo}
          errors={errors.yearTo}
        />
        <div className="grid gap-2">
          <Label htmlFor="publishStatus">Visibility</Label>
          <select id="publishStatus" name="publishStatus" defaultValue={values.publishStatus} className={selectClass}>
            {Object.entries(PUBLISH_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="lifecycleStatus">Lifecycle</Label>
          <select
            id="lifecycleStatus"
            name="lifecycleStatus"
            defaultValue={values.lifecycleStatus}
            className={selectClass}
          >
            {Object.entries(LIFECYCLE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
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
      <div className="grid gap-2">
        <Label htmlFor="notes">Notes (optional)</Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={values.notes ?? ""}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
        />
        {errors.notes && <p className="text-sm text-destructive">{errors.notes.join(" ")}</p>}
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
