"use client";
// Content translations (English and Slovenian) in an admin form, in a collapsible section below the main fields.
// Empty field: users in that language see the Serbian text.
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { TRANSLATION_SUFFIXES } from "@/lib/i18n/translation-fields";
import { Collapsible } from "./form-layout";

const LANGUAGE_LABELS = { En: "English", Sl: "Slovenian" } as const satisfies Record<string, MessageKey>;

const controlClass =
  "w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export type TranslatedField = {
  name: string;
  label: MessageKey;
  /** Number of rows for longer text (description); without it, a single-line field. */
  rows?: number;
  maxLength?: number;
};

export function TranslationFields({
  fields,
  values,
  errors = {},
  defaultOpen,
}: {
  fields: TranslatedField[];
  values: Record<string, string | null | undefined>;
  errors?: Record<string, string[] | undefined>;
  defaultOpen?: boolean;
}) {
  const t = useT();
  const keys = fields.flatMap((field) => TRANSLATION_SUFFIXES.map((suffix) => `${field.name}${suffix}`));
  const filled = keys.filter((key) => values[key]?.trim()).length;
  const hasError = keys.some((key) => errors[key]);

  return (
    <Collapsible
      title={t("Translations (EN, SI)")}
      summary={t("{filled} of {total} filled", { filled, total: keys.length })}
      defaultOpen={defaultOpen ?? hasError}
    >
      <p className="text-sm text-muted-foreground">
        {t("Leave a field empty and users in that language see the Serbian text.")}
      </p>
      {fields.map((field) => (
        <div key={field.name} className="grid gap-4 sm:grid-cols-2">
          {TRANSLATION_SUFFIXES.map((suffix) => {
            const name = `${field.name}${suffix}`;
            const fieldErrors = errors[name];
            const props = {
              id: name,
              name,
              defaultValue: values[name] ?? "",
              maxLength: field.maxLength,
              "aria-invalid": fieldErrors ? true : undefined,
            };
            return (
              <div key={name} className="grid content-start gap-2">
                <Label htmlFor={name}>
                  {t(field.label)} · {t(LANGUAGE_LABELS[suffix])}
                </Label>
                {field.rows ? (
                  <textarea {...props} rows={field.rows} className={`py-2 ${controlClass}`} />
                ) : (
                  <input {...props} className={`h-9 ${controlClass}`} />
                )}
                {fieldErrors && <p className="text-sm text-destructive">{fieldErrors.map((e) => t.raw(e)).join(" ")}</p>}
              </div>
            );
          })}
        </div>
      ))}
    </Collapsible>
  );
}
