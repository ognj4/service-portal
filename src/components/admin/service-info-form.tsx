"use client";
// Service info / bulletin form: number, title, type, brand, date, languages, serial numbers,
// short description and file (PDF or Word, optional).
import { useActionState } from "react";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { LANGUAGES, type LanguageCode } from "@/lib/documents/documents";
import { SERVICE_INFO_TYPE_LABELS, SERVICE_INFO_TYPES } from "@/lib/service-info/service-info";
import { DOCUMENT_ACCEPT } from "@/lib/storage/file-type";
import type { FormState } from "@/lib/auth/validation";
import { inputClass } from "./document-form";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { SERVICE_INFO_TRANSLATED } from "@/lib/service-info/service-info";
import { VisibilityField } from "./visibility-field";

type Initial = {
  number?: string;
  title?: string;
  type?: string;
  summary?: string | null;
  serialApplicability?: string | null;
  issueDate?: string;
  brandId?: string | null;
  languages?: string[];
  visibility?: string;
  [translation: string]: unknown;
};

type State = FormState & { attempt?: number };

export function ServiceInfoForm({
  action: serverAction,
  initial = {},
  brands,
  hasFile,
  showVisibility,
  cancelHref,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  brands: { id: string; name: string }[];
  /** Edit: a file already exists, a new one replaces it. */
  hasFile?: boolean;
  /** Visibility picker (admins only; a technician's post is always internal until an admin changes it). */
  showVisibility?: boolean;
  cancelHref?: string;
  submitLabel: string;
}) {
  const t = useT();
  // After the response we rebuild the form (key={attempt}) with what the admin sent.
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(SERVICE_INFO_TRANSLATED, initial),
    number: initial.number ?? "",
    title: initial.title ?? "",
    type: initial.type ?? "",
    summary: initial.summary ?? "",
    serialApplicability: initial.serialApplicability ?? "",
    issueDate: initial.issueDate ?? "",
    brandId: initial.brandId ?? "",
    visibility: initial.visibility ?? "INTERNAL",
    languages: (initial.languages ?? []).join(","),
  };
  const selected = new Set(values.languages.split(",").filter(Boolean));

  return (
    <form action={action} className="grid gap-6" key={state.attempt ?? 0}>
      <FormMessage message={state.message} success={state.success} />
      <Panel title={t("Details")}>

        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <FormField
            name="number"
            label={t("Number")}
            defaultValue={values.number}
            errors={errors.number}
            placeholder="SB-2026-001"
            required
            maxLength={50}
          />
          <FormField name="title" label={t("Title")} defaultValue={values.title} errors={errors.title} required maxLength={200} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="type">{t("Type")}</Label>
            <select
              id="type"
              name="type"
              defaultValue={values.type}
              aria-invalid={errors.type ? true : undefined}
              className={`h-9 ${inputClass}`}
            >
              <option value="">{t("Select a type")}</option>
              {SERVICE_INFO_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(SERVICE_INFO_TYPE_LABELS[type])}
                </option>
              ))}
            </select>
            {errors.type && <p className="text-sm text-destructive">{errors.type.map((e) => t.raw(e)).join(" ")}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="brandId">{t("Brand (optional)")}</Label>
            <select
              id="brandId"
              name="brandId"
              defaultValue={values.brandId}
              aria-invalid={errors.brandId ? true : undefined}
              className={`h-9 ${inputClass}`}
            >
              <option value="">{t("All brands")}</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
            {errors.brandId && <p className="text-sm text-destructive">{errors.brandId.map((e) => t.raw(e)).join(" ")}</p>}
          </div>
          <FormField
            name="issueDate"
            label={t("Issue date (optional)")}
            type="date"
            defaultValue={values.issueDate}
            errors={errors.issueDate}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("Languages")}</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4">
            {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
              <label key={code} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="languages" value={code} defaultChecked={selected.has(code)} />
                {t(LANGUAGES[code])}
              </label>
            ))}
          </div>
          {errors.languages && <p className="text-sm text-destructive">{errors.languages.map((e) => t.raw(e)).join(" ")}</p>}
        </fieldset>

        <div className={showVisibility ? "grid gap-4 sm:grid-cols-[minmax(0,1fr)_18rem]" : "grid"}>
          <FormField
            name="serialApplicability"
            label={t("Serial numbers (optional)")}
            defaultValue={values.serialApplicability}
            errors={errors.serialApplicability}
            placeholder={t("e.g. from 2401000 to 2405999")}
            maxLength={500}
          />
          {showVisibility && <VisibilityField value={values.visibility || "INTERNAL"} errors={errors.visibility} selectClass={inputClass} />}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="summary">{t("Summary (optional)")}</Label>
          <textarea
            id="summary"
            name="summary"
            rows={5}
            defaultValue={values.summary}
            aria-invalid={errors.summary ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.summary && <p className="text-sm text-destructive">{errors.summary.map((e) => t.raw(e)).join(" ")}</p>}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="file">{hasFile ? "Replace file (optional)" : "File (optional)"}</Label>
          <input
            id="file"
            name="file"
            type="file"
            accept={DOCUMENT_ACCEPT}
            aria-invalid={errors.file ? true : undefined}
            className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
          />
          <p className="text-xs text-muted-foreground">{t("PDF or Word (DOCX), up to 50 MB.")}</p>
          {errors.file && <p className="text-sm text-destructive">{errors.file.map((e) => t.raw(e)).join(" ")}</p>}
          {state.attempt && !state.success && !errors.file ? (
            <p className="text-xs text-muted-foreground">{t("If you chose a file, choose it again before saving.")}</p>
          ) : null}
        </div>

      </Panel>

      <TranslationFields
        fields={[
          { name: "title", label: "Title", maxLength: 200 },
          { name: "summary", label: "Summary", rows: 4 },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} submitLabel={submitLabel} cancelHref={cancelHref} />
    </form>
  );
}
