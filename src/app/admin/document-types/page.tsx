// Vrste dokumenata: dodavanje, preimenovanje, redosled i brisanje nekorišćenih.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteDocumentType, saveDocumentType } from "./actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { DocumentTypeForm } from "@/components/admin/document-type-form";

export const metadata: Metadata = { title: "Document types · Admin · Service Portal" };

export default function DocumentTypesPage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        ← All documents
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Document types</h1>
        <p className="text-sm text-muted-foreground">
          Documents on device pages are grouped by type, in this order (smaller number first).
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Types />
      </Suspense>
    </div>
  );
}

async function Types() {
  await requireAdmin();
  const types = await db.documentType.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { documents: true } } },
  });
  return (
    <>
      <section className="grid gap-2 rounded-xl border p-4">
        <h2 className="text-sm font-medium">Add a type</h2>
        <DocumentTypeForm action={saveDocumentType.bind(null, null)} submitLabel="Add" />
      </section>
      <ul className="divide-y rounded-xl border">
        {types.map((type) => (
          <li key={type.id} className="flex flex-wrap items-start gap-4 px-4 py-3">
            <DocumentTypeForm
              action={saveDocumentType.bind(null, type.id)}
              initial={{ name: type.name, sortOrder: type.sortOrder }}
              submitLabel="Save"
            />
            <span className="pt-1.5 text-sm text-muted-foreground">
              {type._count.documents === 1 ? "1 document" : `${type._count.documents} documents`}
            </span>
            {type._count.documents === 0 && (
              <div className="ml-auto">
                <DeleteButton action={deleteDocumentType.bind(null, type.id)} confirmText={`Delete ${type.name}?`} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
