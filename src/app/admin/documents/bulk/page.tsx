// Masovni upload dokumenata: više PDF/DOCX fajlova odjednom. Portal predlaže vrstu, jezike i uređaje
// iz naziva fajla (ili iz tabele), admin to proveri i ispravi, a dokumenti se prave kao nacrti.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { BulkDocuments } from "@/components/admin/bulk-documents";
import { checkBulk, prepareBulk, uploadBulkDocument } from "./actions";

export const metadata: Metadata = { title: "Bulk upload · Documents · Admin · Service Portal" };

export default function BulkDocumentsPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm">
          <Link href="/admin/documents" className="text-muted-foreground hover:underline">
            Documents
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Bulk upload</h1>
        <p className="text-sm text-muted-foreground">
          Choose many PDF or Word files at once. The portal suggests the document type, languages, version and products
          from each file name; check and correct them before uploading. Documents are created as drafts: publish them on
          the Documents page when they are ready.
        </p>
      </div>
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">Use a table instead of file names</summary>
        <div className="mt-3 grid gap-2 text-muted-foreground">
          <p>
            Optional: add an Excel or CSV table with one row per file. Columns: <span className="text-foreground">File name</span>{" "}
            (required, exactly as the file), Title, Type (name of the document type), Languages (e.g. &quot;en, sr&quot;),
            Products (article numbers, e.g. &quot;052345, 052346 @ 2022+&quot;), Version, Issue date (YYYY-MM-DD), Market,
            Description. Values from the table replace the suggestions from file names.
          </p>
          <p>
            Products: separate article numbers with commas. Write &quot;@ revision&quot; after an article number to link
            the document only to that revision.
          </p>
        </div>
      </details>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireAdmin();
  const types = await db.documentType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  return <BulkDocuments types={types} prepare={prepareBulk} check={checkBulk} upload={uploadBulkDocument} />;
}
