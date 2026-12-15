"use client";
// Forma dokumenta: naziv, vrsta, jezici, tržište i opis. Za novi dokument i prva verzija fajla.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import { LANGUAGES, type LanguageCode } from "@/lib/documents/documents";
import { DOCUMENT_ACCEPT } from "@/lib/storage/file-type";
import type { FormState } from "@/lib/auth/validation";

export const inputClass =
  "w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

type Initial = {
  title?: string;
  typeId?: string;
  description?: string | null;
  market?: string | null;
  languages?: string[];
};

type State = FormState & { attempt?: number };

export function DocumentForm({
  action: serverAction,
  initial = {},
  types,
  withFile,
  productId,
  cancelHref,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  types: { id: string; name: string }[];
  /** Novi dokument: i polja prve verzije sa fajlom. */
  withFile?: boolean;
  /** Novi dokument otvoren sa stranice uređaja: odmah ga vežemo za taj uređaj. */
  productId?: string;
  cancelHref?: string;
  submitLabel: string;
}) {
  // React posle slanja vraća polja na početne vrednosti; zato ih posle odgovora pravimo iznova
  // (key={attempt}) sa onim što je admin poslao.
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  const values = state.values ?? {
    title: initial.title ?? "",
    typeId: initial.typeId ?? "",
    description: initial.description ?? "",
    market: initial.market ?? "",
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
        <p className="text-sm text-muted-foreground">Choose the file again before saving.</p>
      ) : null}

      <Panel title="Details">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <FormField
            name="title"
            label="Title"
            defaultValue={values.title}
            errors={errors.title}
            required
            maxLength={200}
            autoFocus={!initial.title}
          />

          <div className="grid content-start gap-2">
            <Label htmlFor="typeId">Type</Label>
            <select
              id="typeId"
              name="typeId"
              defaultValue={values.typeId}
              aria-invalid={errors.typeId ? true : undefined}
              className={`h-9 ${inputClass}`}
            >
              <option value="">Select a type</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
            {errors.typeId && <p className="text-sm text-destructive">{errors.typeId.join(" ")}</p>}
          </div>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Languages in the file</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4">
            {(Object.keys(LANGUAGES) as LanguageCode[]).map((code) => (
              <label key={code} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="languages" value={code} defaultChecked={selected.has(code)} />
                {LANGUAGES[code]}
              </label>
            ))}
          </div>
          {errors.languages && <p className="text-sm text-destructive">{errors.languages.join(" ")}</p>}
        </fieldset>

        <FormField
          name="market"
          label="Market (optional)"
          defaultValue={values.market}
          errors={errors.market}
          placeholder="Leave empty if it applies to all markets"
          maxLength={100}
        />

        <div className="grid gap-2">
          <Label htmlFor="description">Description (optional)</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={values.description}
            aria-invalid={errors.description ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.join(" ")}</p>}
        </div>

      </Panel>

      {withFile && (
        <Panel title="File">
          <VersionFields values={values} errors={errors} />
        </Panel>
      )}

      <FormActions
        pending={pending}
        submitLabel={submitLabel}
        pendingLabel={withFile ? "Uploading…" : "Saving…"}
        cancelHref={cancelHref}
      />
    </form>
  );
}

/** Polja verzije: oznaka, datum izdanja, napomena i fajl. */
function VersionFields({
  values,
  errors,
}: {
  values: Record<string, string>;
  errors: Record<string, string[] | undefined>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="versionLabel"
          label="Version"
          defaultValue={values.versionLabel}
          errors={errors.versionLabel}
          placeholder="e.g. 1.0 or 2024-03"
          required
          maxLength={50}
        />
        <FormField name="issueDate" label="Issue date (optional)" type="date" defaultValue={values.issueDate} errors={errors.issueDate} />
      </div>
      <FormField name="notes" label="Version notes (optional)" defaultValue={values.notes} errors={errors.notes} maxLength={1000} />
      <div className="grid gap-2">
        <Label htmlFor="file">File</Label>
        <input
          id="file"
          name="file"
          type="file"
          accept={DOCUMENT_ACCEPT}
          required
          aria-invalid={errors.file ? true : undefined}
          className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
        />
        <p className="text-xs text-muted-foreground">PDF or Word (DOCX), up to 50 MB.</p>
        {errors.file && <p className="text-sm text-destructive">{errors.file.join(" ")}</p>}
      </div>
    </>
  );
}

/** Forma za novu verziju fajla postojećeg dokumenta. */
export function VersionUploadForm({
  action: serverAction,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  // Posle uspeha prazna forma; posle greške ono što je admin uneo.
  const values = (!state.success && state.values) || { versionLabel: "", issueDate: "", notes: "" };
  return (
    <form action={action} className="grid max-w-2xl gap-4" key={state.attempt ?? 0}>
      <FormMessage message={state.message} success={state.success} />
      <VersionFields values={values} errors={state.errors ?? {}} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Uploading…" : "Upload new version"}
        </Button>
      </div>
    </form>
  );
}
