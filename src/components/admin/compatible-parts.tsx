"use client";
// Kompatibilni delovi uređaja (ručne veze): unos više šifara odjednom i lista sa uklanjanjem.
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import { ConfirmButton } from "./confirm-button";
import { PartStatusBadge } from "./part-status-badge";
import { inputClass } from "./document-form";
import type { FormState } from "@/lib/auth/validation";
import type { PartStatus } from "@/generated/prisma/enums";
import { useT } from "@/lib/i18n/client";

type Row = { id: string; partNumber: string; name: string; status: PartStatus; inPartsList: boolean };

export function CompatibleParts({
  rows,
  addAction,
  removeAction,
}: {
  rows: Row[];
  addAction: (prev: FormState, formData: FormData) => Promise<FormState>;
  removeAction: (partId: string) => Promise<void>;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(addAction, {});
  const errors = state.errors?.partNumbers;
  return (
    <div className="grid gap-4">
      <form action={action} className="grid max-w-2xl gap-2" key={state.success ? state.message : "form"}>
        <Label htmlFor="partNumbers">{t("Add part numbers")}</Label>
        <textarea
          id="partNumbers"
          name="partNumbers"
          rows={3}
          defaultValue={state.success ? "" : (state.values?.partNumbers ?? "")}
          placeholder={t("One per line, or separated by ; or , (you can paste a column from Excel)")}
          aria-invalid={errors ? true : undefined}
          className={`py-2 font-mono ${inputClass}`}
        />
        {errors && <p className="text-sm text-destructive">{errors.map((e) => t.raw(e)).join(" ")}</p>}
        <FormMessage message={state.message} success={state.success} />
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? t("Adding…") : t("Add compatible parts")}
          </Button>
        </div>
      </form>
      {rows.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("No extra compatible parts.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("Part number")}</th>
                <th className="px-4 py-3 font-medium">{t("Name")}</th>
                <th className="px-4 py-3 font-medium">{t("Status")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-mono">
                    <Link href={`/admin/parts/${row.id}`} className="hover:underline">
                      {row.partNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {row.name}
                    {row.inPartsList && <div className="text-xs text-muted-foreground">{t("Also in the parts list above")}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <PartStatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <form action={removeAction.bind(null, row.id)}>
                      <ConfirmButton variant="outline" size="sm" confirmText={t("Remove {name} from compatible parts?", { name: row.partNumber })}>
                        {t("Remove")}
                      </ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
