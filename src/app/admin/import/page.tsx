// Uvoz iz Excela/CSV-a: uređaji, rezervni delovi, liste delova uređaja i šifre na webshopovima.
// Tok: šablon → upload → pregled izmena, grešaka i upozorenja → potvrda → uvoz → zapis u audit log.
import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { KINDS } from "@/lib/import/columns";
import { ImportForm } from "@/components/admin/import-form";
import { checkImportFile, runImportFile } from "./actions";

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export const metadata: Metadata = { title: "Import · Admin · Service Portal" };

export default function ImportPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Import from Excel or CSV</h1>
        <p className="text-sm text-muted-foreground">
          Add or update brands, categories, products, spare parts, product parts lists and part codes on webshops. Nothing changes until you
          check the preview and confirm. If any row has an error, nothing is imported.
        </p>
        <p className="text-sm">
          <a href="/admin/import/template" className="font-medium text-primary underline-offset-4 hover:underline">
            Download the Excel template
          </a>{" "}
          <span className="text-muted-foreground">(one sheet for each kind of data, with instructions).</span>
        </p>
      </div>
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">Sheets and columns</summary>
        <div className="mt-3 grid gap-4">
          {KINDS.map((kind) => (
            <div key={kind.kind}>
              <p className="font-medium">{kind.sheetName}</p>
              <ul className="mt-1 grid gap-0.5 text-muted-foreground">
                {kind.columns.map((column) => (
                  <li key={column.key}>
                    <span className="text-foreground">{column.label}</span>
                    {column.required && " (required)"}
                    {column.help && ` · ${column.help}`}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-muted-foreground">
            Empty cell = keep the current value. A dash (-) clears an optional value. A CSV file holds one sheet; its
            kind is recognized from the column names.
          </p>
        </div>
      </details>
      <ImportForm check={checkImportFile} run={runImportFile} />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <RecentImports />
      </Suspense>
    </div>
  );
}

type ImportAudit = { fileName?: string; changes?: number; sheets?: { sheet: string; create: number; update: number; delete: number }[] };

async function RecentImports() {
  await requireAdmin();
  const imports = await db.auditLog.findMany({
    where: { action: "IMPORT" },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, createdAt: true, after: true, actor: { select: { firstName: true, lastName: true } } },
  });
  if (imports.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-lg font-semibold">Recent imports</h2>
      <ul className="divide-y rounded-xl border text-sm">
        {imports.map((entry) => {
          const after = (entry.after ?? {}) as ImportAudit;
          return (
            <li key={entry.id} className="grid gap-1 px-4 py-3">
              <div className="flex flex-wrap gap-x-3">
                <span className="font-medium">{after.fileName}</span>
                <span className="text-muted-foreground">
                  {dateTime.format(entry.createdAt)}
                  {entry.actor && ` · ${entry.actor.firstName} ${entry.actor.lastName}`}
                </span>
              </div>
              <span className="text-muted-foreground">
                {(after.sheets ?? []).map((s) => `${s.sheet}: ${s.create} new, ${s.update} updated${s.delete ? `, ${s.delete} removed` : ""}`).join(" · ")}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
