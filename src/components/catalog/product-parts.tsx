// Tabela rezervnih delova na stranici uređaja. Uz deo koji je zamenjen prikazujemo novi deo.
// Kad nije izabrana revizija, a neki redovi važe samo za jednu reviziju, prikazujemo i kolonu "Revision".
import Link from "next/link";
import { comparePositions } from "@/lib/parts/parts";
import type { PartStatus } from "@/generated/prisma/enums";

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
  productRevision: { label: string } | null;
  part: Part;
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

export function ProductParts({ rows, showRevision }: { rows: ProductPartRow[]; showRevision: boolean }) {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort(byPosition);
  const revisionColumn = showRevision && rows.some((r) => r.productRevisionId !== null);

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">
        Spare parts <span className="text-sm font-normal text-muted-foreground">({rows.length})</span>
      </h2>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="w-16 px-4 py-2 font-medium">Pos.</th>
              <th className="px-4 py-2 font-medium">Part number</th>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="w-16 px-4 py-2 font-medium">Qty</th>
              {revisionColumn && <th className="w-28 px-4 py-2 font-medium">Revision</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {sorted.map(({ id, position, quantity, notes, productRevision, part }) => (
              <tr key={id} className="align-top">
                <td className="px-4 py-2 font-medium">{position ?? "—"}</td>
                <td className="px-4 py-2">
                  <PartLink part={part} />
                  {part.replacedBy && part.replacedBy.status !== "ARCHIVED" && (
                    <div className="mt-1 text-xs">
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700">
                        Replaced by
                      </span>{" "}
                      <PartLink part={part.replacedBy} />
                    </div>
                  )}
                </td>
                <td className="px-4 py-2">
                  {part.name}
                  {notes && <div className="text-xs text-muted-foreground">{notes}</div>}
                </td>
                <td className="px-4 py-2">{quantity}</td>
                {revisionColumn && (
                  <td className="px-4 py-2 text-muted-foreground">{productRevision?.label ?? "All"}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
