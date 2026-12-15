"use client";
// Forma rezervnog dela: šifra, naziv, OEM šifra, status, opis, zamenski deo i kompatibilni uređaji.
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { inputClass } from "./document-form";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { ProductPicker, type PickedProduct } from "./product-picker";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import type { FormState } from "@/lib/auth/validation";
import type { PartStatus } from "@/generated/prisma/enums";

type Initial = {
  id?: string;
  partNumber?: string;
  name?: string;
  description?: string | null;
  oemPartNumber?: string | null;
  status?: PartStatus;
  replacementPartNumber?: string | null;
  supersessionNote?: string | null;
  compatibleProducts?: PickedProduct[];
};

type State = FormState & { attempt?: number };

export function PartForm({
  action: serverAction,
  initial = {},
  cancelHref,
  searchProducts,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  cancelHref: string;
  searchProducts: (query: string) => Promise<PickedProduct[]>;
}) {
  // Izbor uređaja je van forme sa `key`, da ostane posle greške pri čuvanju.
  const [compatible, setCompatible] = useState<PickedProduct[]>(initial.compatibleProducts ?? []);
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  const values = state.values ?? {
    partNumber: initial.partNumber ?? "",
    name: initial.name ?? "",
    description: initial.description ?? "",
    oemPartNumber: initial.oemPartNumber ?? "",
    status: initial.status ?? "ACTIVE",
    replacementPartNumber: initial.replacementPartNumber ?? "",
    supersessionNote: initial.supersessionNote ?? "",
  };

  return (
    <form action={action} className="grid gap-6" key={state.attempt ?? 0}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />
      <Panel title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            name="partNumber"
            label="Part number"
            defaultValue={values.partNumber}
            errors={errors.partNumber}
            required
            maxLength={50}
            autoCapitalize="characters"
            autoFocus={!initial.id}
          />
          <FormField
            name="oemPartNumber"
            label="OEM part number (optional)"
            defaultValue={values.oemPartNumber}
            errors={errors.oemPartNumber}
            maxLength={50}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <FormField name="name" label="Name" defaultValue={values.name} errors={errors.name} required maxLength={200} />
          <div className="grid gap-2">
            <Label htmlFor="status">Status</Label>
            <select id="status" name="status" defaultValue={values.status} className={`h-9 ${inputClass}`}>
              {(Object.keys(PART_STATUS_LABELS) as PartStatus[]).map((status) => (
                <option key={status} value={status}>
                  {PART_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="description">Description (optional)</Label>
          <textarea
            id="description"
            name="description"
            rows={2}
            defaultValue={values.description}
            aria-invalid={errors.description ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.join(" ")}</p>}
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">Archived parts are hidden from users.</p>
      </Panel>

      <Panel
        title="Replacement"
        description="If a newer part replaced this one, enter its number and usually set the status to Discontinued. Users see the replacement next to this part."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            name="replacementPartNumber"
            label="Replaced by (part number)"
            defaultValue={values.replacementPartNumber}
            errors={errors.replacementPartNumber}
            maxLength={50}
            autoCapitalize="characters"
          />
          <FormField
            name="supersessionNote"
            label="Note (optional)"
            defaultValue={values.supersessionNote}
            errors={errors.supersessionNote}
            placeholder="e.g. Use the new part from serial number 12000"
            maxLength={500}
          />
        </div>
      </Panel>

      <Panel
        title="Compatible devices"
        description="Devices this part also fits. Devices that have this part in their spare parts list count automatically."
      >
        <ProductPicker
          name="compatibleProductIds"
          label="Add compatible device"
          value={compatible}
          onChange={setCompatible}
          search={searchProducts}
        />
        {errors.compatibleProductIds && (
          <p className="text-sm text-destructive">{errors.compatibleProductIds.join(" ")}</p>
        )}
      </Panel>

      <FormActions pending={pending} cancelHref={cancelHref}>
        {!initial.id && (
          <Button type="submit" name="next" value="new" variant="outline" disabled={pending}>
            Save &amp; add next
          </Button>
        )}
      </FormActions>
    </form>
  );
}
