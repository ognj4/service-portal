"use client";
// Part links on webshops: one row per webshop. The code is pre-filled
// with our part number, but the link exists only once the admin saves it.
import { useActionState } from "react";
import { removePartWebshopLink, savePartWebshopLink } from "@/app/[lang]/admin/webshops/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "./confirm-button";
import { webshopUrl } from "@/lib/webshops/webshops";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { Trash2 } from "lucide-react";

type State = FormState & { attempt?: number };

export type WebshopLinkRow = {
  webshop: { id: string; name: string; urlTemplate: string; status: string; countries: string };
  link: { articleCode: string; url: string | null; externalId: string | null } | null;
};

const cell =
  "h-8 w-full rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive";

function Row({ partId, partNumber, row }: { partId: string; partNumber: string; row: WebshopLinkRow }) {
  const t = useT();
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
  const errors = Object.values(state.errors ?? {}).flat().map((e) => t.raw(e)).join(" ") || (!state.success && state.message ? t.raw(state.message) : undefined);
  const k = state.attempt ?? 0;
  return (
    <tr className="align-top">
      <td className="px-3 py-2">
        <div className="font-medium leading-8">{row.webshop.name}</div>
        <div className="text-xs text-muted-foreground">
          {row.webshop.countries}
          {row.webshop.status !== "ACTIVE" && ` · ${t("archived")}`}
        </div>
      </td>
      <td className="px-3 py-2 leading-8">
        {row.link ? (
          <a href={webshopUrl(row.webshop.urlTemplate, row.link)} target="_blank" rel="noreferrer" className="text-green-700 hover:underline">
            {t("Linked ↗")}
          </a>
        ) : (
          <span className="text-amber-700">{t("Missing")}</span>
        )}
      </td>
      <td className="px-3 py-2">
        <input key={k} name="articleCode" form={formId} defaultValue={values.articleCode} required maxLength={100} aria-label={t("Code on webshop")} className={`${cell} font-mono`} />
      </td>
      <td className="px-3 py-2">
        <input key={k} name="url" form={formId} defaultValue={values.url} maxLength={1000} placeholder={t("Optional exact link")} aria-label={t("Exact link")} className={cell} />
      </td>
      <td className="px-3 py-2">
        <input key={k} name="externalId" form={formId} defaultValue={values.externalId} maxLength={100} placeholder={t("Optional")} aria-label={t("Webshop ID")} className={cell} />
      </td>
      <td className="px-3 py-2">
        <div className="flex gap-1">
          <form id={formId} action={action}>
            <Button type="submit" size="sm" variant={row.link ? "outline" : "default"} disabled={pending}>
              {row.link ? t("Save") : t("Add link")}
            </Button>
          </form>
          {row.link && (
            <form action={removePartWebshopLink.bind(null, partId, row.webshop.id)}>
              <ConfirmButton variant="ghost" size="sm" confirmText={t("Remove the link to {name}?", { name: row.webshop.name })}>
                <Trash2 aria-hidden />
                {t("Remove")}
              </ConfirmButton>
            </form>
          )}
        </div>
        {errors && <p role="alert" className="mt-1 text-xs text-destructive">{errors}</p>}
        {state.success && state.message && <p role="status" className="mt-1 text-xs text-green-700">{t.raw(state.message)}</p>}
      </td>
    </tr>
  );
}

export function PartWebshopLinks({ partId, partNumber, rows }: { partId: string; partNumber: string; rows: WebshopLinkRow[] }) {
  const t = useT();
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[52rem] text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">{t("Webshop")}</th>
            <th className="w-24 px-3 py-2 font-medium">{t("Link")}</th>
            <th className="w-40 px-3 py-2 font-medium">{t("Code on webshop")}</th>
            <th className="px-3 py-2 font-medium">{t("Exact link")}</th>
            <th className="w-32 px-3 py-2 font-medium">{t("Webshop ID")}</th>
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
