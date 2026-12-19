// Bulk document upload: many PDF/DOCX files at once. The portal suggests type, languages and devices
// from the file name (or a table), the admin checks and fixes them, and the documents are created as drafts.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { BulkDocuments } from "@/components/admin/bulk-documents";
import { checkBulk, prepareBulk, uploadBulkDocument } from "./actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Bulk upload", "Documents", "Admin");

export default async function BulkDocumentsPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm">
          <Link href="/admin/documents" className="text-muted-foreground hover:underline">
            {t("Documents")}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Bulk upload")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Choose many PDF or Word files at once. The portal suggests the document type, languages, version and products from each file name; check and correct them before uploading. Documents are created as drafts: publish them on the Documents page when they are ready.")}
        </p>
      </div>
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">{t("Use a table instead of file names")}</summary>
        <div className="mt-3 grid gap-2 text-muted-foreground">
          <p>
            {t("Optional: add an Excel or CSV table with one row per file. Columns: File name (required, exactly as the file), Title, Type (name of the document type), Languages (e.g. \"en, sr\"), Products (article numbers, e.g. \"052345, 052346 @ 2022+\"), Version, Issue date (YYYY-MM-DD), Market, Description. Values from the table replace the suggestions from file names.")}
          </p>
          <p>
            {t("Products: separate article numbers with commas. Write \"@ revision\" after an article number to link the document only to that revision.")}
          </p>
        </div>
      </details>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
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
