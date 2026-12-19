"use client";
// Webshop form: name, URL template with {code}, countries, status and order.
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

type State = FormState & { attempt?: number };
type Initial = { name: string; urlTemplate: string; status: string; sortOrder: number; countryIds: string[] };

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function WebshopForm({
  action: serverAction,
  initial,
  countries,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  countries: { id: string; code: string; name: string }[];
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
  const values = state.values ?? {
    name: initial?.name ?? "",
    urlTemplate: initial?.urlTemplate ?? "",
    status: initial?.status ?? "ACTIVE",
    sortOrder: String(initial?.sortOrder ?? 0),
    countryIds: (initial?.countryIds ?? []).join(","),
  };
  const selected = new Set(values.countryIds.split(",").filter(Boolean));
  const error = (field: string) =>
    errors[field] && <p className="text-sm text-destructive">{errors[field]!.join(" ")}</p>;

  return (
    <form action={action} key={state.attempt ?? 0} className="grid gap-4">
      <FormMessage message={state.message} success={state.success} />
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem_6rem]">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-name`}>{t("Name")}</Label>
          <Input id={`${id}-name`} name="name" defaultValue={values.name} required maxLength={100} placeholder={t("e.g. Webshop Serbia")} />
          {error("name")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-status`}>{t("Status")}</Label>
          <select id={`${id}-status`} name="status" defaultValue={values.status} className={selectClass}>
            <option value="ACTIVE">{t("Active")}</option>
            <option value="ARCHIVED">{t("Archived (hidden from users)")}</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-order`}>{t("Order")}</Label>
          <Input id={`${id}-order`} name="sortOrder" type="number" min={0} defaultValue={values.sortOrder} />
          {error("sortOrder")}
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-url`}>{t("Link template")}</Label>
        <Input
          id={`${id}-url`}
          name="urlTemplate"
          defaultValue={values.urlTemplate}
          required
          maxLength={1000}
          placeholder="https://shop.example.rs/search?q={code}"
          className="font-mono"
        />
        <p className="text-xs text-muted-foreground">
          {"{code}"} {t("is replaced with the part's code on this webshop. A part can also have its exact link.")}
        </p>
        {error("urlTemplate")}
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t("Countries (users from these countries see this webshop)")}</legend>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 md:grid-cols-4">
          {countries.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="countryIds" value={c.id} defaultChecked={selected.has(c.id)} />
              {c.name} <span className="text-muted-foreground">{c.code}</span>
            </label>
          ))}
        </div>
        {error("countryIds")}
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("Saving…") : submitLabel}
        </Button>
      </div>
    </form>
  );
}
