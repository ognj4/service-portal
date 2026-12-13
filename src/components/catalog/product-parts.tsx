"use client";
// Rezervni delovi na stranici uređaja: tabela, a ako uređaj ima crteže, iznad nje izbor crteža.
// Crtež je levo, a tabela desno (na telefonu jedno ispod drugog). Crtež ostaje vidljiv dok se
// tabela skroluje. Klik na broj na crtežu označi red u tabeli, a klik na red označi broj na crtežu.
// Uz deo koji je zamenjen prikazujemo novi deo.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DrawingViewer } from "./drawing-viewer";
import { positionKey } from "@/lib/drawings/positions";
import { comparePositions, rowsForDrawing } from "@/lib/parts/parts";
import { cn } from "@/lib/utils";
import type { PartStatus } from "@/generated/prisma/enums";
import type { ShopLink } from "@/lib/webshops/queries";

type Part = {
  id: string;
  partNumber: string;
  name: string;
  status: PartStatus;
  replacedBy: { id: string; partNumber: string; name: string; status: PartStatus } | null;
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
  pdfFileId: string | null;
  svg: string | null;
};

function PartLink({ part }: { part: { id: string; partNumber: string; status: PartStatus } }) {
  // Arhivirani delovi nemaju svoju stranicu za korisnike.
  if (part.status === "ARCHIVED") return <span className="font-mono">{part.partNumber}</span>;
  return (
    <Link href={`/parts/${part.id}`} className="font-mono font-medium hover:text-primary hover:underline">
      {part.partNumber}
    </Link>
  );
}

function byPosition(a: ProductPartRow, b: ProductPartRow): number {
  // Redovi bez pozicije idu na kraj.
  if (a.position === null || b.position === null) return Number(a.position === null) - Number(b.position === null);
  return comparePositions(a.position, b.position);
}

export function ProductParts({
  rows,
  drawings,
  shopLinks,
  showRevision,
}: {
  rows: ProductPartRow[];
  drawings: ProductDrawing[];
  /** Deo → linkovi ka webshopovima zemlje korisnika. */
  shopLinks: Record<string, ShopLink[]>;
  showRevision: boolean;
}) {
  // Prvi crtež je otvoren odmah; "All parts" prikazuje celu tabelu bez crteža.
  const [drawingId, setDrawingId] = useState<string | null>(drawings[0]?.id ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const drawing = drawings.find((d) => d.id === drawingId) ?? null;

  const visible = useMemo(
    () => [...(drawing ? rowsForDrawing(rows, drawing.id, drawings.length) : rows)].sort(byPosition),
    [rows, drawing, drawings.length],
  );
  // Oblačići na crtežu: pozicija → šifra i naziv dela.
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

  if (rows.length === 0 && drawings.length === 0) return null;
  const revisionColumn = showRevision && visible.some((r) => r.productRevisionId !== null);
  const shopColumn = Object.keys(shopLinks).length > 0;
  // Pored crteža tabela je uža: šifra i naziv dela su u jednoj koloni.
  const compact = !!drawing;
  const pad = compact ? "px-3 py-2" : "px-4 py-2";

  function choose(key: string) {
    setSelected(key);
    // Red izabran na crtežu dovodimo u vidno polje.
    document.querySelector(`[data-row-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">
        Spare parts <span className="text-sm font-normal text-muted-foreground">({rows.length})</span>
      </h2>

      {drawings.length > 0 && (
        <nav aria-label="Drawings" className="flex flex-wrap items-center gap-2">
          {drawings.map((d) => (
            <Chip key={d.id} active={d.id === drawingId} onClick={() => { setDrawingId(d.id); setSelected(null); }}>
              {d.title}
              {d.revisionLabel && <span className="ml-1 opacity-70">({d.revisionLabel})</span>}
            </Chip>
          ))}
          <Chip active={!drawing} onClick={() => { setDrawingId(null); setSelected(null); }}>
            All parts
          </Chip>
        </nav>
      )}

      <div className={cn("grid gap-4", drawing && "items-start lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
        {drawing && (
          <div className="grid gap-2 lg:sticky lg:top-4">
            {drawing.svg ? (
              <DrawingViewer svg={drawing.svg} title={drawing.title} labels={labels} selected={selected} onSelect={choose} />
            ) : (
              <p className="rounded-xl border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                This drawing is available as PDF.
              </p>
            )}
            {drawing.pdfFileId && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/files/${drawing.pdfFileId}`} target="_blank" rel="noreferrer">
                    <Eye /> View PDF
                  </a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/files/${drawing.pdfFileId}?download`}>
                    <Download /> Download PDF
                  </a>
                </Button>
              </div>
            )}
          </div>
        )}

        {visible.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No spare parts listed yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className={cn(pad, "w-14 font-medium")}>Pos.</th>
                  {compact ? (
                    <th className={cn(pad, "font-medium")}>Part</th>
                  ) : (
                    <>
                      <th className={cn(pad, "font-medium")}>Part number</th>
                      <th className={cn(pad, "font-medium")}>Name</th>
                    </>
                  )}
                  <th className={cn(pad, "w-14 font-medium")}>Qty</th>
                  {revisionColumn && <th className={cn(pad, "w-20 font-medium")}>Rev.</th>}
                  {shopColumn && <th className={cn(pad, "font-medium", !compact && "w-40")}>Webshop</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map(({ id, position, quantity, notes, productRevision, part }) => {
                  const key = position ? positionKey(position) : null;
                  const active = key !== null && key === selected;
                  return (
                    <tr
                      key={id}
                      data-row-key={key ?? undefined}
                      aria-selected={drawing ? active : undefined}
                      onClick={drawing?.svg && key && labels.has(key) ? () => setSelected(key) : undefined}
                      className={cn(
                        "align-top transition-colors",
                        drawing?.svg && key && "cursor-pointer hover:bg-muted/50",
                        active && "bg-primary/10 hover:bg-primary/15",
                      )}
                    >
                      <td className={cn(pad, "font-medium", active && "text-primary")}>{position ?? "—"}</td>
                      <td className={pad}>
                        <PartLink part={part} />
                        {compact && <div>{part.name}</div>}
                        {compact && notes && <div className="text-xs text-muted-foreground">{notes}</div>}
                        {part.replacedBy && part.replacedBy.status !== "ARCHIVED" && (
                          <div className="mt-1 text-xs">
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700">
                              Replaced by
                            </span>{" "}
                            <PartLink part={part.replacedBy} />
                          </div>
                        )}
                      </td>
                      {!compact && (
                        <td className={pad}>
                          {part.name}
                          {notes && <div className="text-xs text-muted-foreground">{notes}</div>}
                        </td>
                      )}
                      <td className={pad}>{quantity}</td>
                      {revisionColumn && (
                        <td className={cn(pad, "text-muted-foreground")}>{productRevision?.label ?? "All"}</td>
                      )}
                      {shopColumn && (
                        <td className={pad}>
                          <ShopCell links={shopLinks[part.id] ?? []} />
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
        active ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}

/** Webshop u tabeli: oznake zemalja (RS, BA, SI...). Zemlja korisnika je istaknuta i ide prva. */
function ShopCell({ links }: { links: ShopLink[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {links.map((link) => (
        <a
          key={link.webshop}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`Buy on ${link.webshop}`}
          className={cn(
            "inline-flex items-center gap-1 rounded border px-1.5 text-xs font-medium",
            link.own
              ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
              : "text-muted-foreground hover:border-primary hover:text-primary",
          )}
        >
          {link.countries}
          {link.own && <ExternalLink className="size-3" />}
        </a>
      ))}
    </div>
  );
}
