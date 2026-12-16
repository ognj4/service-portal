"use client";
// Forma rezervnog dela: šifra, OEM šifra i proizvođač, kompatibilni uređaji, naziv, status, opis i zamenski deo.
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
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { PART_TRANSLATED } from "@/lib/parts/parts";

type Initial = {
  id?: string;
  partNumber?: string;
  name?: string;
  description?: string | null;
  oemPartNumber?: string | null;
  oemManufacturer?: string | null;
  status?: PartStatus;
  replacementPartNumber?: string | null;
  supersessionNote?: string | null;
  compatibleProducts?: PickedProduct[];
  [translation: string]: unknown;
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
  const t = useT();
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
    ...translationValues(PART_TRANSLATED, initial),
    partNumber: initial.partNumber ?? "",
    name: initial.name ?? "",
    description: initial.description ?? "",
    oemPartNumber: initial.oemPartNumber ?? "",
    oemManufacturer: initial.oemManufacturer ?? "",
    status: initial.status ?? "ACTIVE",
    replacementPartNumber: initial.replacementPartNumber ?? "",
    supersessionNote: initial.supersessionNote ?? "",
  };

  return (
    <form action={action} className="grid gap-6" key={state.attempt ?? 0}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />
      <Panel title={t("Details")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            name="partNumber"
            label={t("Part number")}
            defaultValue={values.partNumber}
            errors={errors.partNumber}
            required
            maxLength={50}
            autoCapitalize="characters"
            autoFocus={!initial.id}
          />
          <FormField
            name="oemPartNumber"
            label={t("OEM part number (optional)")}
            defaultValue={values.oemPartNumber}
            errors={errors.oemPartNumber}
            maxLength={50}
          />
          <FormField
            name="oemManufacturer"
            label={t("OEM manufacturer (optional)")}
            defaultValue={values.oemManufacturer}
            errors={errors.oemManufacturer}
            maxLength={100}
          />
        </div>
        {/* Kompatibilnost je među glavnim podacima, odmah uz šifru i OEM šifru: po njoj se deo najčešće traži. */}
        <div className="grid gap-2">
          <span className="text-sm font-medium leading-none">{t("Compatible with")}</span>
          <ProductPicker
            name="compatibleProductIds"
            label={t("Add compatible device")}
            value={compatible}
            onChange={setCompatible}
            search={searchProducts}
          />
          {errors.compatibleProductIds && (
            <p className="text-sm text-destructive">{errors.compatibleProductIds.map((e) => t.raw(e)).join(" ")}</p>
          )}
          <p className="text-xs text-muted-foreground">
            {t("Devices this part also fits. Devices that have this part in their spare parts list count automatically.")}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <FormField name="name" label={t("Name")} defaultValue={values.name} errors={errors.name} required maxLength={200} />
          <div className="grid gap-2">
            <Label htmlFor="status">{t("Status")}</Label>
            <select id="status" name="status" defaultValue={values.status} className={`h-9 ${inputClass}`}>
              {(Object.keys(PART_STATUS_LABELS) as PartStatus[]).map((status) => (
                <option key={status} value={status}>
                  {t(PART_STATUS_LABELS[status])}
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
            rows={2}
            defaultValue={values.description}
            aria-invalid={errors.description ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.map((e) => t.raw(e)).join(" ")}</p>}
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">{t("Archived parts are hidden from users.")}</p>
      </Panel>

      <Panel
        title={t("Replacement")}
        description={t("If a newer part replaced this one, enter its number and usually set the status to Discontinued. Users see the replacement next to this part.")}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            name="replacementPartNumber"
            label={t("Replaced by (part number)")}
            defaultValue={values.replacementPartNumber}
            errors={errors.replacementPartNumber}
            maxLength={50}
            autoCapitalize="characters"
          />
          <FormField
            name="supersessionNote"
            label={t("Note (optional)")}
            defaultValue={values.supersessionNote}
            errors={errors.supersessionNote}
            placeholder={t("e.g. Use the new part from serial number 12000")}
            maxLength={500}
          />
        </div>
      </Panel>

      <TranslationFields
        fields={[
          { name: "name", label: "Name", maxLength: 200 },
          { name: "description", label: "Description", rows: 3 },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} cancelHref={cancelHref}>
        {!initial.id && (
          <Button type="submit" name="next" value="new" variant="outline" disabled={pending}>
            {t("Save & add next")}
          </Button>
        )}
      </FormActions>
    </form>
  );
}
