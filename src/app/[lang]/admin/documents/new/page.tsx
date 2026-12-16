// Novi dokument sa prvom verzijom fajla. Sa stranice uređaja dolazi kao ?product=<id>.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { createDocument } from "../actions";
import { documentTypes } from "../options";
import { DocumentForm } from "@/components/admin/document-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New document", "Admin");

type Props = PageProps<"/[lang]/admin/documents/new">;

export default async function NewDocumentPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        {t("← All documents")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New document")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewDocument searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewDocument({ searchParams }: { searchParams: Props["searchParams"] }) {
  const t = await getT();
  await requireAdmin();
  const { product: productParam } = await searchParams;
  const productId = typeof productParam === "string" ? productParam : "";
  const [types, product] = await Promise.all([
    documentTypes(),
    productId ? db.productModel.findUnique({ where: { id: productId }, select: { id: true, name: true } }) : null,
  ]);
  return (
    <>
      {product && (
        <p className="text-sm text-muted-foreground">
          {t("The document will be linked to {name} (all revisions). You can change links after saving.", { name: product.name })}
        </p>
      )}
      <DocumentForm
        action={createDocument}
        types={types}
        withFile
        productId={product?.id}
        cancelHref={product ? `/admin/products/${product.id}` : "/admin/documents"}
        submitLabel={t("Upload and save")}
      />
    </>
  );
}
