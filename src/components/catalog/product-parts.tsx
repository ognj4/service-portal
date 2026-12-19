"use client";
// Spare parts on the device page: a table, and if the device has drawings, a drawing picker above it.
// The drawing is on the left and the table on the right (on phones one below the other). The drawing stays visible while
// the table scrolls. A click on a number on the drawing marks the row in the table, and a click on a row marks the number on the drawing.
// Hovering a row marks the number on the drawing (preview). Search filters the list by position,
// part number and name. Next to a replaced part we show the new part.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Wrench } from "lucide-react";
import { SectionTitle } from "./section-title";
import { DrawingViewer } from "./drawing-viewer";
import { BuyButton } from "./buy-button";
import { useT } from "@/lib/i18n/client";
import { positionKey } from "@/lib/drawings/positions";
import { comparePositions, rowsForDrawing } from "@/lib/parts/parts";
import { partPath } from "@/lib/catalog/links";
import { cn } from "@/lib/utils";
import type { PartStatus } from "@/generated/prisma/enums";
import type { ShopLink } from "@/lib/webshops/queries";

type Part = {
  id: string;
  slug: string;
  partNumber: string;
  name: string;
  status: PartStatus;
  compatibleWith: string | null;
  replacedBy: { id: string; slug: string; partNumber: string; name: string; status: PartStatus } | null;
};

export type ProductPartRow = {
  id: string;
  position: string | null;
  quantity: number;
  notes: string | null;
  productRevisionId: string | null;
  drawingId: string | null;
  productRevision: { label: string } | null;
  part: Part;
};

export type ProductDrawing = {
  id: string;
  title: string;
  revisionLabel: string | null;
};

function PartLink({
  part,
  className,
}: {
  part: { slug: string; partNumber: string; name: string; status: PartStatus };
  className?: string;
}) {
  // Archived parts have no page of their own.
  if (part.status === "ARCHIVED") return <span className={cn("font-mono", className)}>{part.partNumber}</span>;
  return (
    <Link
      href={partPath(part)}
      onClick={(e) => e.stopPropagation()}
      className={cn("font-mono hover:text-primary hover:underline", className)}
    >
      {part.partNumber}
    </Link>
  );
}

/** Whether a row matches the search (position, part number, name, new part). */
function matches(row: ProductPartRow, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return [row.position, row.part.partNumber, row.part.name, row.part.replacedBy?.partNumber, row.notes, row.part.compatibleWith].some((v) =>
    v?.toLowerCase().includes(q),
  );
}

function byPosition(a: ProductPartRow, b: ProductPartRow): number {
  // Rows without a position go last.
  if (a.position === null || b.position === null) return Number(a.position === null) - Number(b.position === null);
  return comparePositions(a.position, b.position);
}

export function ProductParts({
  id,
  rows,
  drawings,
  shopLinks,
  showRevision,
}: {
  id?: string;
  rows: ProductPartRow[];
  drawings: ProductDrawing[];
  /** Part → webshop links for the viewer's country. */
  shopLinks: Record<string, ShopLink[]>;
  showRevision: boolean;
}) {
  // The first drawing is open right away; "All parts" shows the whole table without a drawing.
  const t = useT();
  const [drawingId, setDrawingId] = useState<string | null>(drawings[0]?.id ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const drawing = drawings.find((d) => d.id === drawingId) ?? null;

  const visible = useMemo(
    () => [...(drawing ? rowsForDrawing(rows, drawing.id, drawings.length) : rows)].sort(byPosition),
    [rows, drawing, drawings.length],
  );
  // Tooltips on the drawing: position → part number and name.
  const labels = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of visible) {
      if (!row.position) continue;
      const key = positionKey(row.position);
      const text = `${row.part.partNumber} ${row.part.name}`;
      map.set(key, map.has(key) ? `${map.get(key)}; ${text}` : text);
    }
    return map;
  }, [visible]);

  const shown = visible.filter((row) => matches(row, query.trim()));

  if (rows.length === 0 && drawings.length === 0) return null;
  const showRevisions = showRevision && visible.some((r) => r.productRevisionId !== null);
  const shopColumn = Object.keys(shopLinks).length > 0;
  // Next to the drawing the table is narrower: part number, name and revision are in one column.
  const compact = !!drawing;
  const revisionColumn = showRevisions && !compact;
  const pad = compact ? "px-3 py-2.5" : "px-4 py-2.5";

  function choose(key: string) {
    setSelected(key);
    // If the search hides the chosen part, we clear it.
    if (!shown.some((r) => r.position && positionKey(r.position) === key)) setQuery("");
    // We scroll the row chosen on the drawing into view.
    requestAnimationFrame(() =>
      document.querySelector(`[data-row-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }

  return (
    <section id={id} className="grid scroll-mt-20 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
      <SectionTitle icon={Wrench} count={rows.length}>
        {drawings.length > 0 ? t("Exploded view & spare parts") : t("Spare parts")}
      </SectionTitle>

      {drawings.length > 0 && (
        <nav aria-label={t("Drawings")} className="flex flex-wrap items-center gap-1.5">
          {drawings.map((d) => (
            <Chip key={d.id} active={d.id === drawingId} onClick={() => { setDrawingId(d.id); setSelected(null); }}>
              {d.title}
              {d.revisionLabel && <span className="ml-1 opacity-70">({d.revisionLabel})</span>}
            </Chip>
          ))}
          <Chip active={!drawing} onClick={() => { setDrawingId(null); setSelected(null); }}>
            {t("All parts")}
          </Chip>
        </nav>
      )}
      </div>

      <div className={cn("grid gap-4", compact && "items-start lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]")}>
        {drawing && (
          <div className="lg:sticky lg:top-16">
            <DrawingViewer
              key={drawing.id}
              src={`/api/drawings/${drawing.id}`}
              title={drawing.title}
              labels={labels}
              selected={selected}
              hovered={hovered}
              onSelect={choose}
            />
          </div>
        )}

        {visible.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("No spare parts listed yet.")}</p>
        ) : (
          <div className="overflow-hidden rounded-xl border">
            <div className="border-b p-2.5">
              <label className="flex h-9 items-center gap-2 rounded-lg border border-input px-3 focus-within:border-primary">
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={drawing ? t("Search in this drawing: position, number or name") : t("Search position, number or name")}
                  aria-label={t("Search spare parts")}
                  className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </label>
            </div>
            {shown.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">{t("No parts match “{query}”.", { query: query.trim() })}</p>
            ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className={cn(pad, "font-medium", compact ? "w-12" : "w-16")}>{t("Pos.")}</th>
                  {compact ? (
                    <th className={cn(pad, "font-medium")}>{t("Part")}</th>
                  ) : (
                    <>
                      <th className={cn(pad, "font-medium")}>{t("Part number")}</th>
                      <th className={cn(pad, "font-medium")}>{t("Name")}</th>
                    </>
                  )}
                  <th className={cn(pad, "font-medium", compact ? "w-12" : "w-16")}>{t("Qty")}</th>
                  {revisionColumn && <th className={cn(pad, "w-20 font-medium")}>{t("Rev.")}</th>}
                  {shopColumn && <th className={cn(pad, "text-right font-medium", !compact && "w-40")}>{t("Webshop")}</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map(({ id, position, quantity, notes, productRevision, part }) => {
                  const key = position ? positionKey(position) : null;
                  const active = key !== null && key === selected;
                  const onDrawing = !!drawing && key !== null && labels.has(key);
                  return (
                    <tr
                      key={id}
                      data-row-key={key ?? undefined}
                      aria-selected={drawing ? active : undefined}
                      onClick={onDrawing ? () => setSelected(active ? null : key) : undefined}
                      onMouseEnter={onDrawing ? () => setHovered(key) : undefined}
                      onMouseLeave={onDrawing ? () => setHovered(null) : undefined}
                      className={cn(
                        "align-top transition-colors",
                        onDrawing && "cursor-pointer hover:bg-muted/50",
                        active && "bg-accent shadow-[inset_3px_0_0_var(--primary)] hover:bg-accent",
                      )}
                    >
                      <td className={pad}>
                        {position ? (
                          <span
                            className={cn(
                              "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold",
                              active ? "bg-primary text-primary-foreground" : "bg-foreground text-background",
                            )}
                          >
                            {position}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className={pad}>
                        {compact ? (
                          <>
                            <div className="font-medium break-words">{part.name}</div>
                            <PartLink part={part} className="text-xs text-muted-foreground" />
                          </>
                        ) : (
                          <PartLink part={part} className="font-medium" />
                        )}
                        {compact && showRevisions && productRevision && (
                          <span className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-xs whitespace-nowrap text-muted-foreground">
                            {t("Rev.")} {productRevision.label}
                          </span>
                        )}
                        {compact && notes && <div className="text-xs text-muted-foreground">{notes}</div>}
                        {compact && part.compatibleWith && (
                          <div className="text-xs text-muted-foreground">
                            {t("Compatible with")}: {part.compatibleWith}
                          </div>
                        )}
                        {part.replacedBy && part.replacedBy.status !== "ARCHIVED" && (
                          <div className="mt-1 text-xs">
                            <span className="rounded-full bg-accent px-2 py-0.5 font-medium text-orange-700">
                              {t("Replaced by")}
                            </span>{" "}
                            <PartLink part={part.replacedBy} />
                          </div>
                        )}
                      </td>
                      {!compact && (
                        <td className={cn(pad, "break-words")}>
                          {part.name}
                          {notes && <div className="text-xs text-muted-foreground">{notes}</div>}
                          {part.compatibleWith && (
                            <div className="text-xs text-muted-foreground">
                              {t("Compatible with")}: {part.compatibleWith}
                            </div>
                          )}
                        </td>
                      )}
                      <td className={pad}>{quantity}</td>
                      {revisionColumn && (
                        <td className={cn(pad, "text-muted-foreground")}>{productRevision?.label ?? t("All")}</td>
                      )}
                      {shopColumn && (
                        <td className={cn(pad, "text-right")}>
                          <BuyButton links={shopLinks[part.id] ?? []} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-sm transition",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}
