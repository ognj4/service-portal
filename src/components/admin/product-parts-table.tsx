"use client";
// Tabela rezervnih delova uređaja u adminu. Svaki red se menja na licu mesta (Save),
// a na dnu je prazan red za novi deo. Ako šifra još ne postoji, deo se pravi sam.
// Kolona "Drawing" postoji kad uređaj ima bar dva crteža (sa jednim crtežem svi delovi su na njemu).
import { useActionState } from "react";
import Link from "next/link";
import { addProductPart, removeProductPart, updateProductPart } from "@/app/[lang]/admin/products/part-actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "./confirm-button";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";

export type PartRow = {
  id: string;
  position: string | null;
  quantity: number;
  notes: string | null;
  productRevisionId: string | null;
  drawingId: string | null;
  part: {
    id: string;
    partNumber: string;
    name: string;
    status: string;
    replacedBy: { id: string; partNumber: string } | null;
  };
};

type Revision = { id: string; label: string };
type Drawing = { id: string; title: string };
type State = FormState & { attempt?: number };

const cell = "h-8 w-full rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive";

function useRowAction(serverAction: (prev: FormState, formData: FormData) => Promise<FormState>) {
  return useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
}

function errorText(state: State) {
  const errors = Object.values(state.errors ?? {}).flat().filter(Boolean);
  return errors.join(" ") || (!state.success ? state.message : undefined);
}

function RevisionSelect({ formId, value, revisions }: { formId: string; value: string; revisions: Revision[] }) {
  const t = useT();
  return (
    <select name="revisionId" form={formId} defaultValue={value} aria-label={t("Revision")} className={cell}>
      <option value="">{t("All revisions")}</option>
      {revisions.map((r) => (
        <option key={r.id} value={r.id}>
          {t("Only {label}", { label: r.label })}
        </option>
      ))}
    </select>
  );
}

function DrawingSelect({ formId, value, drawings }: { formId: string; value: string; drawings: Drawing[] }) {
  const t = useT();
  return (
    <select name="drawingId" form={formId} defaultValue={value} aria-label={t("Drawing")} className={cell}>
      <option value="">—</option>
      {drawings.map((d) => (
        <option key={d.id} value={d.id}>
          {d.title}
        </option>
      ))}
    </select>
  );
}

function Row({ row, revisions, drawings }: { row: PartRow; revisions: Revision[]; drawings: Drawing[] }) {
  const t = useT();
  const [state, action, pending] = useRowAction(updateProductPart.bind(null, row.id));
  const formId = `row-${row.id}`;
  const values = (!state.success && state.values) || {
    position: row.position ?? "",
    quantity: String(row.quantity),
    revisionId: row.productRevisionId ?? "",
    drawingId: row.drawingId ?? "",
    notes: row.notes ?? "",
  };
  const error = errorText(state);
  const k = state.attempt ?? 0;
  return (
    <tr className="align-top">
      <td className="px-2 py-2">
        <input key={k} name="position" form={formId} defaultValue={values.position} maxLength={20} aria-label={t("Position")} className={cell} />
      </td>
      <td className="px-2 py-2 font-mono text-xs leading-8">
        <Link href={`/admin/parts/${row.part.id}`} className="hover:underline">
          {row.part.partNumber}
        </Link>
        {row.part.replacedBy && (
          <div className="leading-4 text-amber-700">
            → <Link href={`/admin/parts/${row.part.replacedBy.id}`} className="hover:underline">{row.part.replacedBy.partNumber}</Link>
          </div>
        )}
      </td>
      <td className="px-2 py-2 leading-8">
        {row.part.name}
        {row.part.status !== "ACTIVE" && <span className="ml-2 text-xs text-amber-700">{row.part.status.toLowerCase()}</span>}
      </td>
      <td className="px-2 py-2">
        <input key={k} name="quantity" form={formId} type="number" min={1} defaultValue={values.quantity} aria-label={t("Quantity")} className={cell} />
      </td>
      <td className="px-2 py-2">
        <RevisionSelect key={k} formId={formId} value={values.revisionId} revisions={revisions} />
      </td>
      {drawings.length > 1 && (
        <td className="px-2 py-2">
          <DrawingSelect key={k} formId={formId} value={values.drawingId} drawings={drawings} />
        </td>
      )}
      <td className="px-2 py-2">
        <input key={k} name="notes" form={formId} defaultValue={values.notes} maxLength={500} aria-label={t("Notes")} className={cell} />
      </td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <form id={formId} action={action}>
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              {t("Save")}
            </Button>
          </form>
          <form action={removeProductPart.bind(null, row.id)}>
            <ConfirmButton variant="ghost" size="sm" confirmText={t("Remove {name} from this product?", { name: row.part.partNumber })}>
              {t("Remove")}
            </ConfirmButton>
          </form>
        </div>
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{t.raw(error)}</p>}
        {state.success && state.message && <p role="status" className="mt-1 text-xs text-green-700">{t.raw(state.message)}</p>}
      </td>
    </tr>
  );
}

function NewRow({ productId, revisions, drawings }: { productId: string; revisions: Revision[]; drawings: Drawing[] }) {
  const t = useT();
  const [state, action, pending] = useRowAction(addProductPart.bind(null, productId));
  const formId = "new-part-row";
  // Posle uspeha prazan red za sledeći deo; posle greške ono što je admin uneo.
  const values = (!state.success && state.values) || { position: "", partNumber: "", name: "", quantity: "1", revisionId: "", drawingId: "", notes: "" };
  const error = errorText(state);
  const k = state.attempt ?? 0;
  return (
    <>
      <tr className="bg-muted/30 align-top">
        <td className="px-2 py-2">
          <input key={k} name="position" form={formId} defaultValue={values.position} maxLength={20} placeholder={t("Pos.")} aria-label={t("New position")} className={cell} autoFocus={k > 0} />
        </td>
        <td className="px-2 py-2">
          <input key={k} name="partNumber" form={formId} defaultValue={values.partNumber} required maxLength={50} placeholder={t("Part number")} aria-label={t("New part number")} className={`${cell} font-mono`} />
        </td>
        <td className="px-2 py-2">
          <input key={k} name="name" form={formId} defaultValue={values.name} maxLength={200} placeholder={t("Name (only for a new part)")} aria-label={t("New part name")} className={cell} />
        </td>
        <td className="px-2 py-2">
          <input key={k} name="quantity" form={formId} type="number" min={1} defaultValue={values.quantity} aria-label={t("New quantity")} className={cell} />
        </td>
        <td className="px-2 py-2">
          <RevisionSelect key={k} formId={formId} value={values.revisionId} revisions={revisions} />
        </td>
        {drawings.length > 1 && (
          <td className="px-2 py-2">
            <DrawingSelect key={k} formId={formId} value={values.drawingId} drawings={drawings} />
          </td>
        )}
        <td className="px-2 py-2">
          <input key={k} name="notes" form={formId} defaultValue={values.notes} maxLength={500} placeholder={t("Notes")} aria-label={t("New notes")} className={cell} />
        </td>
        <td className="px-2 py-2">
          <form id={formId} action={action}>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? t("Adding…") : t("Add")}
            </Button>
          </form>
        </td>
      </tr>
      {(error || (state.success && state.message)) && (
        <tr>
          <td colSpan={drawings.length > 1 ? 8 : 7} className="px-2 pb-2">
            {error ? (
              <p role="alert" className="text-sm text-destructive">{t.raw(error)}</p>
            ) : (
              <p role="status" className="text-sm text-green-700">{t.raw(state.message ?? "")}</p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

export function ProductPartsTable({
  productId,
  rows,
  revisions,
  drawings,
}: {
  productId: string;
  rows: PartRow[];
  revisions: Revision[];
  drawings: Drawing[];
}) {
  const t = useT();
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[56rem] text-sm">
        <thead className="bg-muted/50 text-left text-muted-foreground">
          <tr>
            <th className="w-20 px-2 py-2 font-medium">{t("Pos.")}</th>
            <th className="w-40 px-2 py-2 font-medium">{t("Part number")}</th>
            <th className="px-2 py-2 font-medium">{t("Name")}</th>
            <th className="w-20 px-2 py-2 font-medium">{t("Qty")}</th>
            <th className="w-36 px-2 py-2 font-medium">{t("Revision")}</th>
            {drawings.length > 1 && <th className="w-40 px-2 py-2 font-medium">{t("Drawing")}</th>}
            <th className="px-2 py-2 font-medium">{t("Notes")}</th>
            <th className="w-40 px-2 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <Row key={row.id} row={row} revisions={revisions} drawings={drawings} />
          ))}
          <NewRow productId={productId} revisions={revisions} drawings={drawings} />
        </tbody>
      </table>
    </div>
  );
}
