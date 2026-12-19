"use client";
// Drawing form: title, revision and SVG file. The same form for a new drawing and for editing.
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import { DRAWING_SVG_ACCEPT } from "@/lib/drawings/drawings";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

type State = FormState & { attempt?: number };

const fileClass =
  "max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent";
const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function DrawingForm({
  action: serverAction,
  initial,
  revisions,
  hasSvg,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: { title: string; revisionId: string; titleEn?: string | null; titleSl?: string | null };
  revisions: { id: string; label: string }[];
  hasSvg?: boolean;
  submitLabel: string;
}) {
  const t = useT();
  const id = useId();
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  // A new drawing is empty after success; editing keeps what was saved.
  const values = (!state.success || initial ? state.values : undefined) ?? {
    title: initial?.title ?? "",
    revisionId: initial?.revisionId ?? "",
    titleEn: initial?.titleEn ?? "",
    titleSl: initial?.titleSl ?? "",
  };

  return (
    <form action={action} key={state.attempt ?? 0} className="grid gap-4">
      <FormMessage message={state.message} success={state.success} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-title`}>{t("Title")}</Label>
          <Input
            id={`${id}-title`}
            name="title"
            defaultValue={values.title}
            required
            maxLength={200}
            placeholder={t("e.g. Engine")}
            aria-invalid={errors.title ? true : undefined}
          />
          {errors.title && <p className="text-sm text-destructive">{errors.title.map((e) => t.raw(e)).join(" ")}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-rev`}>{t("Revision")}</Label>
          <select id={`${id}-rev`} name="revisionId" defaultValue={values.revisionId} className={selectClass}>
            <option value="">{t("All revisions")}</option>
            {revisions.map((r) => (
              <option key={r.id} value={r.id}>
                {t("Only {label}", { label: r.label })}
              </option>
            ))}
          </select>
          {errors.revisionId && <p className="text-sm text-destructive">{errors.revisionId.map((e) => t.raw(e)).join(" ")}</p>}
        </div>
        {(["En", "Sl"] as const).map((suffix) => (
          <div key={suffix} className="grid gap-2">
            <Label htmlFor={`${id}-title${suffix}`}>
              {t("Title")} · {suffix === "En" ? t("English") : t("Slovenian")}
            </Label>
            <Input id={`${id}-title${suffix}`} name={`title${suffix}`} defaultValue={values[`title${suffix}`]} maxLength={200} />
          </div>
        ))}
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={`${id}-svg`}>{hasSvg ? t("Replace SVG (optional)") : t("SVG file")}</Label>
        <input id={`${id}-svg`} name="svg" type="file" accept={DRAWING_SVG_ACCEPT} required={!hasSvg} className={fileClass} />
        <p className="text-xs text-muted-foreground">
          {t("Numbers on the drawing are matched to the Pos. column of the spare parts table. Up to 20 MB. PDF drawings go to Documents, type Exploded view.")}
        </p>
        {errors.svg && <p className="text-sm text-destructive">{errors.svg.map((e) => t.raw(e)).join(" ")}</p>}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("Saving…") : submitLabel}
        </Button>
      </div>
    </form>
  );
}
