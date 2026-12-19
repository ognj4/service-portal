"use client";
// Support phones form: a number field for each country and one for the international number.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormMessage } from "@/components/auth/form-field";
import { CountryFlag } from "@/components/support/country-flag";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

type Country = { id: string; code: string; name: string; phone: string };

export function SupportPhonesForm({
  action: serverAction,
  countries,
  international,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  countries: Country[];
  international: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  const value = (field: string, initial: string) => state.values?.[field] ?? initial;
  const rows = [
    ...countries.map((c) => ({ field: c.id, country: c.code as string | null, label: c.name, note: c.code, initial: c.phone })),
    { field: "international", country: null, label: t("International"), note: t("everyone else"), initial: international },
  ];

  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <FormMessage message={state.message} success={state.success} />
      <div className="divide-y rounded-xl border bg-card">
        {rows.map((row) => (
          <div key={row.field} className="grid gap-2 px-4 py-3 sm:grid-cols-[14rem_1fr] sm:items-center">
            <label htmlFor={`phone-${row.field}`} className="flex items-center gap-2 text-sm font-medium">
              <CountryFlag country={row.country} className="text-muted-foreground" />
              {row.label}
              <span className="text-xs font-normal text-muted-foreground">{row.note}</span>
            </label>
            <div className="grid gap-1">
              <Input
                id={`phone-${row.field}`}
                name={row.field}
                type="tel"
                inputMode="tel"
                maxLength={30}
                defaultValue={value(row.field, row.initial)}
                placeholder={t("e.g. +381 11 123 4567")}
                aria-invalid={errors[row.field] ? true : undefined}
              />
              {errors[row.field] && <p className="text-sm text-destructive">{errors[row.field]!.map((e) => t.raw(e)).join(" ")}</p>}
            </div>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t("Leave a field empty to hide that country from the list.")}</p>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("Saving…") : t("Save")}
        </Button>
      </div>
    </form>
  );
}
