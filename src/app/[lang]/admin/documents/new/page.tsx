// New document with its first file version. From a device page it comes as ?product=<id>.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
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
  const user = await requireContributor();
  const isAdmin = canAccessAdmin(user.role);
  const { product: productParam } = await searchParams;
  const productId = typeof productParam === "string" ? productParam : "";
  const [types, product] = await Promise.all([
    documentTypes(),
    productId
      ? db.productModel.findFirst({ where: { id: productId, ...(isAdmin ? {} : PUBLIC_PRODUCT) }, select: { id: true, name: true } })
      : null,
  ]);
  return (
    <>
      {!isAdmin && (
        <p className="text-sm text-muted-foreground">
          {t("It is published right away for employees and technicians. After saving, link it to devices. An admin can edit and translate it, or make it visible to users.")}
        </p>
      )}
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
        showVisibility={isAdmin}
        cancelHref={product ? `/admin/products/${product.id}` : "/admin/documents"}
        submitLabel={t("Upload and save")}
      />
    </>
  );
}
