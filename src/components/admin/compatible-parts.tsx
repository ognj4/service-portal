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
  const [state, action, pending] = useActionState(addAction, {});
  const errors = state.errors?.partNumbers;
  return (
    <div className="grid gap-4">
      <form action={action} className="grid max-w-2xl gap-2" key={state.success ? state.message : "form"}>
        <Label htmlFor="partNumbers">Add part numbers</Label>
        <textarea
          id="partNumbers"
          name="partNumbers"
          rows={3}
          defaultValue={state.success ? "" : (state.values?.partNumbers ?? "")}
          placeholder="One per line, or separated by ; or , (you can paste a column from Excel)"
          aria-invalid={errors ? true : undefined}
          className={`py-2 font-mono ${inputClass}`}
        />
        {errors && <p className="text-sm text-destructive">{errors.join(" ")}</p>}
        <FormMessage message={state.message} success={state.success} />
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add compatible parts"}
          </Button>
        </div>
      </form>
      {rows.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No extra compatible parts.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Part number</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Status</th>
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
                    {row.inPartsList && <div className="text-xs text-muted-foreground">Also in the parts list above</div>}
                  </td>
                  <td className="px-4 py-3">
                    <PartStatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <form action={removeAction.bind(null, row.id)}>
                      <ConfirmButton variant="outline" size="sm" confirmText={`Remove ${row.partNumber} from compatible parts?`}>
                        Remove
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
