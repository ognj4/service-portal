"use client";
// Jedan red vrste dokumenta (naziv i redosled) ili forma za novu vrstu.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/auth/validation";

type State = FormState & { attempt?: number };

export function DocumentTypeForm({
  action: serverAction,
  initial,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: { name: string; sortOrder: number };
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const values = state.values ?? { name: initial?.name ?? "", sortOrder: String(initial?.sortOrder ?? 0) };
  const errors = [...(state.errors?.name ?? []), ...(state.errors?.sortOrder ?? [])];
  return (
    <form action={action} className="grid gap-1" key={state.attempt ?? 0}>
      <div className="flex flex-wrap items-center gap-2">
        <Input name="name" aria-label="Name" defaultValue={values.name} required maxLength={100} className="h-8 w-64" placeholder="e.g. Owner manual" />
        <Input name="sortOrder" aria-label="Order" type="number" min={0} defaultValue={values.sortOrder} className="h-8 w-20" />
        <Button type="submit" size="sm" variant={initial ? "outline" : "default"} disabled={pending}>
          {submitLabel}
        </Button>
        {state.success && state.message && <span role="status" className="text-sm text-green-700">{state.message}</span>}
      </div>
      {(errors.length > 0 || (state.message && !state.success)) && (
        <p role="alert" className="text-sm text-destructive">
          {errors.join(" ") || state.message}
        </p>
      )}
    </form>
  );
}
