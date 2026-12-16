// Vrste dokumenata: dodavanje, preimenovanje, redosled i brisanje nekorišćenih.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteDocumentType, saveDocumentType } from "./actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { DocumentTypeForm } from "@/components/admin/document-type-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Document types", "Admin");

export default async function DocumentTypesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        {t("← All documents")}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Document types")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Documents on device pages are grouped by type, in this order (smaller number first).")}
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Types />
      </Suspense>
    </div>
  );
}

async function Types() {
  const t = await getT();
  await requireAdmin();
  const types = await db.documentType.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { documents: true } } },
  });
  return (
    <>
      <section className="grid gap-2 rounded-xl border p-4">
        <h2 className="text-sm font-medium">{t("Add a type")}</h2>
        <DocumentTypeForm action={saveDocumentType.bind(null, null)} submitLabel={t("Add")} />
      </section>
      <ul className="divide-y rounded-xl border">
        {types.map((type) => (
          <li key={type.id} className="flex flex-wrap items-start gap-4 px-4 py-3">
            <DocumentTypeForm
              action={saveDocumentType.bind(null, type.id)}
              initial={type}
              submitLabel={t("Save")}
            />
            <span className="pt-1.5 text-sm text-muted-foreground">
              {t.n(type._count.documents, "{n} documents")}
            </span>
            {type._count.documents === 0 && (
              <div className="ml-auto">
                <DeleteButton action={deleteDocumentType.bind(null, type.id)} confirmText={t("Delete {name}?", { name: type.name })} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
