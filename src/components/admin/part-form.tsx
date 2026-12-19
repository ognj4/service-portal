"use client";
// Spare part form: part number, OEM number and manufacturer, compatible devices (text), name, status, category, description and replacement part.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { inputClass } from "./document-form";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import type { FormState } from "@/lib/auth/validation";
import type { PartStatus } from "@/generated/prisma/enums";
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { PART_TRANSLATED } from "@/lib/parts/parts";
import { Plus } from "lucide-react";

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
  compatibleWith?: string | null;
  partCategoryId?: string | null;
  [translation: string]: unknown;
};

type State = FormState & { attempt?: number };

export function PartForm({
  action: serverAction,
  initial = {},
  cancelHref,
  categoryOptions,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  cancelHref: string;
  /** Part categories with the full path ("Engine > Filters > Air filters"). */
  categoryOptions: { id: string; label: string; leaf: boolean }[];
}) {
  const t = useT();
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
    compatibleWith: initial.compatibleWith ?? "",
    status: initial.status ?? "ACTIVE",
    replacementPartNumber: initial.replacementPartNumber ?? "",
    supersessionNote: initial.supersessionNote ?? "",
    partCategoryId: initial.partCategoryId ?? "",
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
        {/* Compatibility is among the main details, right next to the part number and OEM number: people most often search by it. */}
        <div className="grid gap-2">
          <Label htmlFor="compatibleWith">{t("Compatible with (optional)")}</Label>
          <textarea
            id="compatibleWith"
            name="compatibleWith"
            rows={2}
            maxLength={2000}
            defaultValue={values.compatibleWith}
            placeholder={t("e.g. VTB 850, VTB 950, older cultivator K-12")}
            aria-invalid={errors.compatibleWith ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.compatibleWith && <p className="text-sm text-destructive">{errors.compatibleWith.map((e) => t.raw(e)).join(" ")}</p>}
          <p className="text-xs text-muted-foreground">
            {t("Free text: the devices this part fits, also old machines that are not in the portal. Users see it on the part page.")}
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
          <Label htmlFor="partCategoryId">{t("Part category")}</Label>
          <select
            id="partCategoryId"
            name="partCategoryId"
            defaultValue={values.partCategoryId}
            aria-invalid={errors.partCategoryId ? true : undefined}
            className={`h-9 ${inputClass}`}
          >
            <option value="">{t("No category")}</option>
            {categoryOptions.map((option) => (
              // Categories with subcategories are shown for orientation; a part goes into a subgroup (last level).
              <option key={option.id} value={option.id} disabled={!option.leaf && option.id !== values.partCategoryId}>
                {option.label}
              </option>
            ))}
          </select>
          {errors.partCategoryId && <p className="text-sm text-destructive">{errors.partCategoryId.map((e) => t.raw(e)).join(" ")}</p>}
          <p className="text-xs text-muted-foreground">
            {t("Used only to find the part on the All parts page. On devices the part stays listed by drawing.")}
          </p>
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
            <Plus aria-hidden />
            {t("Save & add next")}
          </Button>
        )}
      </FormActions>
    </form>
  );
}
