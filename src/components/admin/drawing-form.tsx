"use client";
// Forma crteža: naziv, revizija i fajlovi (PDF, SVG ili oba). Ista forma za novi crtež i za izmenu.
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import { DRAWING_PDF_ACCEPT, DRAWING_SVG_ACCEPT } from "@/lib/drawings/drawings";
import type { FormState } from "@/lib/auth/validation";

type State = FormState & { attempt?: number };

const fileClass =
  "max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent";
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function DrawingForm({
  action: serverAction,
  initial,
  revisions,
  hasPdf,
  hasSvg,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: { title: string; revisionId: string };
  revisions: { id: string; label: string }[];
  hasPdf?: boolean;
  hasSvg?: boolean;
  submitLabel: string;
}) {
  const id = useId();
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  // Novi crtež je posle uspeha prazan; izmena zadržava ono što je sačuvano.
  const values = (!state.success || initial ? state.values : undefined) ?? { title: initial?.title ?? "", revisionId: initial?.revisionId ?? "" };

  return (
    <form action={action} key={state.attempt ?? 0} className="grid gap-4">
      <FormMessage message={state.message} success={state.success} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-title`}>Title</Label>
          <Input
            id={`${id}-title`}
            name="title"
            defaultValue={values.title}
            required
            maxLength={200}
            placeholder="e.g. Engine"
            aria-invalid={errors.title ? true : undefined}
          />
          {errors.title && <p className="text-sm text-destructive">{errors.title.join(" ")}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-rev`}>Revision</Label>
          <select id={`${id}-rev`} name="revisionId" defaultValue={values.revisionId} className={selectClass}>
            <option value="">All revisions</option>
            {revisions.map((r) => (
              <option key={r.id} value={r.id}>
                Only {r.label}
              </option>
            ))}
          </select>
          {errors.revisionId && <p className="text-sm text-destructive">{errors.revisionId.join(" ")}</p>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-pdf`}>{hasPdf ? "Replace PDF" : "PDF (optional)"}</Label>
          <input id={`${id}-pdf`} name="pdf" type="file" accept={DRAWING_PDF_ACCEPT} className={fileClass} />
          <p className="text-xs text-muted-foreground">For viewing and download. Up to 50 MB.</p>
          {errors.pdf && <p className="text-sm text-destructive">{errors.pdf.join(" ")}</p>}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-svg`}>{hasSvg ? "Replace SVG" : "SVG (optional)"}</Label>
          <input id={`${id}-svg`} name="svg" type="file" accept={DRAWING_SVG_ACCEPT} className={fileClass} />
          <p className="text-xs text-muted-foreground">
            Interactive drawing. Numbers on it are matched to the Pos. column. Up to 20 MB.
          </p>
          {errors.svg && <p className="text-sm text-destructive">{errors.svg.join(" ")}</p>}
        </div>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
