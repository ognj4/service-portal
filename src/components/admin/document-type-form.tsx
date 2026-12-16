"use client";
// Jedan red vrste dokumenta (naziv i redosled) ili forma za novu vrstu.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

type State = FormState & { attempt?: number };

export function DocumentTypeForm({
  action: serverAction,
  initial,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: { name: string; sortOrder: number; nameEn?: string | null; nameSl?: string | null };
  submitLabel: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const values = state.values ?? {
    name: initial?.name ?? "",
    sortOrder: String(initial?.sortOrder ?? 0),
    nameEn: initial?.nameEn ?? "",
    nameSl: initial?.nameSl ?? "",
  };
  const errors = Object.values(state.errors ?? {}).flat().map((e) => t.raw(e));
  return (
    <form action={action} className="grid gap-1" key={state.attempt ?? 0}>
      <div className="flex flex-wrap items-center gap-2">
        <Input name="name" aria-label={t("Name")} defaultValue={values.name} required maxLength={100} className="h-8 w-64" placeholder={t("e.g. Owner manual")} />
        <Input name="nameEn" aria-label={t("Name · English")} defaultValue={values.nameEn} maxLength={100} className="h-8 w-48" placeholder="EN" />
        <Input name="nameSl" aria-label={t("Name · Slovenian")} defaultValue={values.nameSl} maxLength={100} className="h-8 w-48" placeholder="SI" />
        <Input name="sortOrder" aria-label={t("Order")} type="number" min={0} defaultValue={values.sortOrder} className="h-8 w-20" />
        <Button type="submit" size="sm" variant={initial ? "outline" : "default"} disabled={pending}>
          {submitLabel}
        </Button>
        {state.success && state.message && <span role="status" className="text-sm text-green-700">{t.raw(state.message)}</span>}
      </div>
      {(errors.length > 0 || (state.message && !state.success)) && (
        <p role="alert" className="text-sm text-destructive">
          {errors.join(" ") || t.raw(state.message)}
        </p>
      )}
    </form>
  );
}
