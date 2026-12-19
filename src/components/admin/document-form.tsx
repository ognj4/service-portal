"use client";
// Document form: title, type, languages, market and description. For a new document also the first file version.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { LANGUAGES, type LanguageCode } from "@/lib/documents/documents";
import { DOCUMENT_ACCEPT } from "@/lib/storage/file-type";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { DOCUMENT_TRANSLATED } from "@/lib/documents/documents";
import { VisibilityField } from "./visibility-field";

export const inputClass =
  "w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

type Initial = {
  title?: string;
  typeId?: string;
  description?: string | null;
  market?: string | null;
  languages?: string[];
  visibility?: string;
  [translation: string]: unknown;
};

type State = FormState & { attempt?: number };

export function DocumentForm({
  action: serverAction,
  initial = {},
  types,
  withFile,
  productId,
  showVisibility,
  cancelHref,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  types: { id: string; name: string }[];
  /** New document: also the fields of the first version with the file. */
  withFile?: boolean;
  /** New document opened from a device page: we link it to that device right away. */
  productId?: string;
  /** Visibility picker (admins only; a technician's document is always internal until an admin changes it). */
  showVisibility?: boolean;
  cancelHref?: string;
  submitLabel: string;
}) {
  const t = useT();
  // After a submit React resets the fields to their starting values, so after the response we rebuild them
  // (key={attempt}) with what the admin sent.
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(DOCUMENT_TRANSLATED, initial),
    title: initial.title ?? "",
    typeId: initial.typeId ?? "",
    description: initial.description ?? "",
    market: initial.market ?? "",
    visibility: initial.visibility ?? "PUBLIC",
    languages: (initial.languages ?? []).join(","),
    versionLabel: "1.0",
    issueDate: "",
    notes: "",
  };
  const selected = new Set(values.languages.split(",").filter(Boolean));

  return (
    <form action={action} className="grid gap-6" key={state.attempt ?? 0}>
      {productId && <input type="hidden" name="productId" value={productId} />}
      <FormMessage message={state.message} success={state.success} />
      {withFile && errors.file === undefined && state.attempt && !state.success ? (
        <p className="text-sm text-muted-foreground">{t("Choose the file again before saving.")}</p>
      ) : null}

      <Panel title={t("Details")}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <FormField
            name="title"
            label={t("Title")}
            defaultValue={values.title}
            errors={errors.title}
            required
            maxLength={200}
            autoFocus={!initial.title}
          />

          <div className="grid content-start gap-2">
            <Label htmlFor="typeId">{t("Type")}</Label>
            <select
              id="typeId"
              name="typeId"
              defaultValue={values.typeId}
              aria-invalid={errors.typeId ? true : undefined}
              className={`h-9 ${inputClass}`}
            >
              <option value="">{t("Select a type")}</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
            {errors.typeId && <p className="text-sm text-destructive">{errors.typeId.map((e) => t.raw(e)).join(" ")}</p>}
          </div>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("Languages in the file")}</legend>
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
            name="market"
            label={t("Market (optional)")}
            defaultValue={values.market}
            errors={errors.market}
            placeholder={t("Leave empty if it applies to all markets")}
            maxLength={100}
          />
          {showVisibility && <VisibilityField value={values.visibility || "PUBLIC"} errors={errors.visibility} selectClass={inputClass} />}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="description">{t("Description (optional)")}</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={values.description}
            aria-invalid={errors.description ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.map((e) => t.raw(e)).join(" ")}</p>}
        </div>

      </Panel>

      {withFile && (
        <Panel title={t("File")}>
          <VersionFields values={values} errors={errors} />
        </Panel>
      )}

      <TranslationFields
        fields={[
          { name: "title", label: "Title", maxLength: 200 },
          { name: "description", label: "Description", rows: 3 },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions
        pending={pending}
        submitLabel={submitLabel}
        pendingLabel={withFile ? t("Uploading…") : t("Saving…")}
        cancelHref={cancelHref}
      />
    </form>
  );
}

/** Version fields: label, issue date, note and file. */
function VersionFields({
  values,
  errors,
}: {
  values: Record<string, string>;
  errors: Record<string, string[] | undefined>;
}) {
  const t = useT();
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="versionLabel"
          label={t("Version")}
          defaultValue={values.versionLabel}
          errors={errors.versionLabel}
          placeholder={t("e.g. 1.0 or 2024-03")}
          required
          maxLength={50}
        />
        <FormField name="issueDate" label={t("Issue date (optional)")} type="date" defaultValue={values.issueDate} errors={errors.issueDate} />
      </div>
      <FormField name="notes" label={t("Version notes (optional)")} defaultValue={values.notes} errors={errors.notes} maxLength={1000} />
      <div className="grid gap-2">
        <Label htmlFor="file">{t("File")}</Label>
        <input
          id="file"
          name="file"
          type="file"
          accept={DOCUMENT_ACCEPT}
          required
          aria-invalid={errors.file ? true : undefined}
          className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
        />
        <p className="text-xs text-muted-foreground">{t("PDF or Word (DOCX), up to 50 MB.")}</p>
        {errors.file && <p className="text-sm text-destructive">{errors.file.map((e) => t.raw(e)).join(" ")}</p>}
      </div>
    </>
  );
}

/** Form for a new file version of an existing document. */
export function VersionUploadForm({
  action: serverAction,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  // After success an empty form; after an error what the admin entered.
  const values = (!state.success && state.values) || { versionLabel: "", issueDate: "", notes: "" };
  return (
    <form action={action} className="grid max-w-2xl gap-4" key={state.attempt ?? 0}>
      <FormMessage message={state.message} success={state.success} />
      <VersionFields values={values} errors={state.errors ?? {}} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("Uploading…") : t("Upload new version")}
        </Button>
      </div>
    </form>
  );
}
