"use client";
// A device's spare parts table in the admin. Each row is edited in place (Save),
// and at the bottom there is an empty row for a new part. If the part number doesn't exist yet, the part is created.
// The "Drawing" column exists when the device has at least two drawings (with one drawing all parts are on it).
// Above the table are search, sorting and a drawing filter (browser only, nothing is saved).
// Rows can be selected and saved or removed at once; an icon copies a row (e.g. for another drawing).
// "Compatible with" belongs to the part itself: it is saved as soon as the field loses focus, separately from the Save button.
import { useActionState, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Copy, Save, Trash2, X } from "lucide-react";
import {
  addProductPart,
  duplicateProductPart,
  removeProductPart,
  removeProductParts,
  saveProductParts,
  updateProductPart,
} from "@/app/[lang]/admin/products/part-actions";
import { savePartCompatibleWith } from "@/app/[lang]/admin/parts/actions";
import { Button } from "@/components/ui/button";
import { CompatibleWithCell } from "./compatible-with-cell";
import { ConfirmButton } from "./confirm-button";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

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
    compatibleWith: string | null;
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

const NO_DRAWING = "none";
const ROW_FIELDS = ["position", "quantity", "revisionId", "drawingId", "notes"] as const;
const checkbox = "size-4 accent-primary";

/** Current (maybe unsaved) values of the row, from its form. */
function readRowValues(rowId: string): Record<string, string> | null {
  const form = document.getElementById(`row-${rowId}`);
  if (!(form instanceof HTMLFormElement)) return null;
  const data = new FormData(form);
  return Object.fromEntries(ROW_FIELDS.map((f) => [f, String(data.get(f) ?? "")]));
}
type SortKey = "position" | "partAsc" | "partDesc";
const comparePartNumbers = (a: PartRow, b: PartRow) =>
  a.part.partNumber.localeCompare(b.part.partNumber, undefined, { numeric: true, sensitivity: "base" });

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

function Row({
  row,
  revisions,
  drawings,
  selected,
  onToggle,
}: {
  row: PartRow;
  revisions: Revision[];
  drawings: Drawing[];
  selected: boolean;
  onToggle: (id: string) => void;
}) {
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
    <tr className={cn("align-top", selected && "bg-primary/5")}>
      <td className="px-2 py-2 leading-8">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(row.id)}
          aria-label={t("Select {name}", { name: row.part.partNumber })}
          className={checkbox}
        />
      </td>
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
        <CompatibleWithCell
          key={row.part.compatibleWith ?? ""}
          value={row.part.compatibleWith}
          label={row.part.partNumber}
          save={savePartCompatibleWith.bind(null, row.part.id)}
        />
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
              <Save aria-hidden />
              {t("Save")}
            </Button>
          </form>
          <form action={duplicateProductPart.bind(null, row.id)}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              title={t("Copy row")}
              aria-label={t("Copy row {name}", { name: row.part.partNumber })}
            >
              <Copy className="size-4" />
            </Button>
          </form>
          <form action={removeProductPart.bind(null, row.id)}>
            <ConfirmButton variant="ghost" size="sm" confirmText={t("Remove {name} from this product?", { name: row.part.partNumber })}>
              <Trash2 aria-hidden />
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

function NewRow({
  productId,
  revisions,
  drawings,
  defaultDrawingId,
}: {
  productId: string;
  revisions: Revision[];
  drawings: Drawing[];
  defaultDrawingId: string;
}) {
  const t = useT();
  const [state, action, pending] = useRowAction(addProductPart.bind(null, productId));
  const formId = "new-part-row";
  // After success an empty row for the next part; after an error what the admin entered.
  const values = (!state.success && state.values) || { position: "", partNumber: "", name: "", quantity: "1", revisionId: "", drawingId: defaultDrawingId, notes: "" };
  const error = errorText(state);
  const k = state.attempt ?? 0;
  return (
    <>
      <tr className="bg-muted/30 align-top">
        <td />
        <td className="px-2 py-2">
          <input key={k} name="position" form={formId} defaultValue={values.position} maxLength={20} placeholder={t("Pos.")} aria-label={t("New position")} className={cell} autoFocus={k > 0} />
        </td>
        <td className="px-2 py-2">
          <input key={k} name="partNumber" form={formId} defaultValue={values.partNumber} required maxLength={50} placeholder={t("Part number")} aria-label={t("New part number")} className={`${cell} font-mono`} />
        </td>
        <td className="px-2 py-2">
          <input key={k} name="name" form={formId} defaultValue={values.name} maxLength={200} placeholder={t("Name (only for a new part)")} aria-label={t("New part name")} className={cell} />
        </td>
        <td className="px-2 py-2" />
        <td className="px-2 py-2">
          <input key={k} name="quantity" form={formId} type="number" min={1} defaultValue={values.quantity} aria-label={t("New quantity")} className={cell} />
        </td>
        <td className="px-2 py-2">
          <RevisionSelect key={k} formId={formId} value={values.revisionId} revisions={revisions} />
        </td>
        {drawings.length > 1 && (
          <td className="px-2 py-2">
            <DrawingSelect key={`${k}-${defaultDrawingId}`} formId={formId} value={values.drawingId} drawings={drawings} />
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
          <td colSpan={drawings.length > 1 ? 10 : 9} className="px-2 pb-2">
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
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("position");
  const [drawingFilter, setDrawingFilter] = useState("");
  const hasDrawingColumn = drawings.length > 1;
  const activeDrawing = hasDrawingColumn ? drawingFilter : "";

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (activeDrawing === NO_DRAWING ? row.drawingId !== null : activeDrawing && row.drawingId !== activeDrawing) return false;
      if (!q) return true;
      return (
        row.part.partNumber.toLowerCase().includes(q) ||
        row.part.name.toLowerCase().includes(q) ||
        (row.part.compatibleWith ?? "").toLowerCase().includes(q) ||
        (row.position ?? "").toLowerCase() === q
      );
    });
    // "position" = order from the server (as on the drawing).
    if (sort === "partAsc") filtered.sort(comparePartNumbers);
    if (sort === "partDesc") filtered.sort((a, b) => comparePartNumbers(b, a));
    return filtered;
  }, [rows, query, sort, activeDrawing]);

  const filterActive = Boolean(query.trim() || activeDrawing);

  // Selected rows: actions apply only to those currently visible (the filter is respected).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPending, startBulk] = useTransition();
  const [bulkMessage, setBulkMessage] = useState<{ ok: boolean; text: string; details?: string[] } | null>(null);
  const selectedVisible = visible.filter((r) => selected.has(r.id));
  const allVisibleSelected = visible.length > 0 && selectedVisible.length === visible.length;
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of visible) {
        if (allVisibleSelected) next.delete(r.id);
        else next.add(r.id);
      }
      return next;
    });

  function saveSelected() {
    const payload = selectedVisible.flatMap((r) => {
      const values = readRowValues(r.id);
      return values ? [{ rowId: r.id, values }] : [];
    });
    startBulk(async () => {
      const result = await saveProductParts(productId, payload);
      const numbers = new Map(rows.map((r) => [r.id, r.part.partNumber]));
      setBulkMessage({
        ok: result.failed.length === 0,
        text:
          result.failed.length === 0
            ? t("Saved {count} rows.", { count: result.saved })
            : t("Saved {count} rows, {failed} not saved:", { count: result.saved, failed: result.failed.length }),
        details: result.failed.map((f) => `${numbers.get(f.rowId) ?? "?"}: ${t.raw(f.error)}`),
      });
    });
  }

  function removeSelected() {
    const ids = selectedVisible.map((r) => r.id);
    if (!window.confirm(t("Remove {count} selected parts from this product?", { count: ids.length }))) return;
    startBulk(async () => {
      const removed = await removeProductParts(productId, ids);
      setSelected((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
      setBulkMessage({ ok: true, text: t("Removed {count} rows.", { count: removed }) });
    });
  }
  // A new row gets the drawing from the filter, so parts of one drawing are easier to enter in order.
  const newRowDrawing = activeDrawing && activeDrawing !== NO_DRAWING ? activeDrawing : "";

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Part number or name")}
          aria-label={t("Search parts")}
          className={cn(cell, "w-64")}
        />
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={t("Sort by")} className={cn(cell, "w-auto")}>
          <option value="position">{t("Position (as on the drawing)")}</option>
          <option value="partAsc">{t("Part number, ascending")}</option>
          <option value="partDesc">{t("Part number, descending")}</option>
        </select>
        {hasDrawingColumn && (
          <select value={drawingFilter} onChange={(e) => setDrawingFilter(e.target.value)} aria-label={t("Drawing")} className={cn(cell, "w-auto")}>
            <option value="">{t("All drawings")}</option>
            {drawings.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
            <option value={NO_DRAWING}>{t("No drawing")}</option>
          </select>
        )}
        {filterActive && (
          <>
            <span className="text-muted-foreground">{t("Showing {shown} of {total}.", { shown: visible.length, total: rows.length })}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setDrawingFilter("");
              }}
            >
              <X aria-hidden />
              {t("Clear")}
            </Button>
          </>
        )}
      </div>
      {(selectedVisible.length > 0 || bulkMessage) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          {selectedVisible.length > 0 && (
            <>
              <span className="font-medium">{t("{count} selected", { count: selectedVisible.length })}</span>
              <Button type="button" size="sm" onClick={saveSelected} disabled={bulkPending}>
                <Save aria-hidden />
                {t("Save selected")}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={removeSelected} disabled={bulkPending}>
                <Trash2 aria-hidden />
                {t("Remove selected")}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={bulkPending}>
                <X aria-hidden />
                {t("Clear selection")}
              </Button>
            </>
          )}
          {bulkMessage && (
            <div role={bulkMessage.ok ? "status" : "alert"} className={bulkMessage.ok ? "text-green-700" : "text-destructive"}>
              {bulkMessage.text}
              {bulkMessage.details && bulkMessage.details.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs">
                  {bulkMessage.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="w-8 px-2 py-2">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAll}
                  disabled={visible.length === 0}
                  aria-label={t("Select all shown parts")}
                  className={checkbox}
                />
              </th>
              <th className="w-20 px-2 py-2 font-medium">{t("Pos.")}</th>
              <th className="w-40 px-2 py-2 font-medium">{t("Part number")}</th>
              <th className="px-2 py-2 font-medium">{t("Name")}</th>
              <th className="px-2 py-2 font-medium">{t("Compatible with")}</th>
              <th className="w-20 px-2 py-2 font-medium">{t("Qty")}</th>
              <th className="w-36 px-2 py-2 font-medium">{t("Revision")}</th>
              {hasDrawingColumn && <th className="w-40 px-2 py-2 font-medium">{t("Drawing")}</th>}
              <th className="px-2 py-2 font-medium">{t("Notes")}</th>
              <th className="w-48 px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {visible.map((row) => (
              <Row key={row.id} row={row} revisions={revisions} drawings={drawings} selected={selected.has(row.id)} onToggle={toggle} />
            ))}
            {filterActive && visible.length === 0 && (
              <tr>
                <td colSpan={hasDrawingColumn ? 10 : 9} className="px-2 py-4 text-center text-muted-foreground">
                  {t("No parts match the filter.")}
                </td>
              </tr>
            )}
            <NewRow productId={productId} revisions={revisions} drawings={drawings} defaultDrawingId={newRowDrawing} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
