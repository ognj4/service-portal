"use client";
// Linkovi dela na webshopovima: po jedan red za svaki webshop. Šifra je unapred popunjena
// našom šifrom dela, ali link postoji tek kad ga admin sačuva.
import { useActionState } from "react";
import { removePartWebshopLink, savePartWebshopLink } from "@/app/admin/webshops/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "./confirm-button";
import { webshopUrl } from "@/lib/webshops/webshops";
import type { FormState } from "@/lib/auth/validation";

type State = FormState & { attempt?: number };

export type WebshopLinkRow = {
  webshop: { id: string; name: string; urlTemplate: string; status: string; countries: string };
  link: { articleCode: string; url: string | null; externalId: string | null } | null;
};

const cell =
  "h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive";

function Row({ partId, partNumber, row }: { partId: string; partNumber: string; row: WebshopLinkRow }) {
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await savePartWebshopLink(partId, row.webshop.id, prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const formId = `shop-${row.webshop.id}`;
  const values = (!state.success && state.values) || {
    articleCode: row.link?.articleCode ?? partNumber,
    url: row.link?.url ?? "",
    externalId: row.link?.externalId ?? "",
  };
  const errors = Object.values(state.errors ?? {}).flat().join(" ") || (!state.success ? state.message : undefined);
  const k = state.attempt ?? 0;
  return (
    <tr className="align-top">
      <td className="px-3 py-2">
        <div className="font-medium leading-8">{row.webshop.name}</div>
        <div className="text-xs text-muted-foreground">
          {row.webshop.countries}
          {row.webshop.status !== "ACTIVE" && " · archived"}
        </div>
      </td>
      <td className="px-3 py-2 leading-8">
        {row.link ? (
          <a href={webshopUrl(row.webshop.urlTemplate, row.link)} target="_blank" rel="noreferrer" className="text-green-700 hover:underline">
            Linked ↗
          </a>
        ) : (
          <span className="text-amber-700">Missing</span>
        )}
      </td>
      <td className="px-3 py-2">
        <input key={k} name="articleCode" form={formId} defaultValue={values.articleCode} required maxLength={100} aria-label="Code on webshop" className={`${cell} font-mono`} />
      </td>
      <td className="px-3 py-2">
        <input key={k} name="url" form={formId} defaultValue={values.url} maxLength={1000} placeholder="Optional exact link" aria-label="Exact link" className={cell} />
      </td>
      <td className="px-3 py-2">
        <input key={k} name="externalId" form={formId} defaultValue={values.externalId} maxLength={100} placeholder="Optional" aria-label="Webshop ID" className={cell} />
      </td>
      <td className="px-3 py-2">
        <div className="flex gap-1">
          <form id={formId} action={action}>
            <Button type="submit" size="sm" variant={row.link ? "outline" : "default"} disabled={pending}>
              {row.link ? "Save" : "Add link"}
            </Button>
          </form>
          {row.link && (
            <form action={removePartWebshopLink.bind(null, partId, row.webshop.id)}>
              <ConfirmButton variant="ghost" size="sm" confirmText={`Remove the link to ${row.webshop.name}?`}>
                Remove
              </ConfirmButton>
            </form>
          )}
        </div>
        {errors && <p role="alert" className="mt-1 text-xs text-destructive">{errors}</p>}
        {state.success && state.message && <p role="status" className="mt-1 text-xs text-green-700">{state.message}</p>}
      </td>
    </tr>
  );
}

export function PartWebshopLinks({ partId, partNumber, rows }: { partId: string; partNumber: string; rows: WebshopLinkRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[52rem] text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Webshop</th>
            <th className="w-24 px-3 py-2 font-medium">Link</th>
            <th className="w-40 px-3 py-2 font-medium">Code on webshop</th>
            <th className="px-3 py-2 font-medium">Exact link</th>
            <th className="w-32 px-3 py-2 font-medium">Webshop ID</th>
            <th className="w-44 px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <Row key={row.webshop.id} partId={partId} partNumber={partNumber} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
