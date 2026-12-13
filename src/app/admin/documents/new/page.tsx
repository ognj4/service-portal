// Novi dokument sa prvom verzijom fajla. Sa stranice uređaja dolazi kao ?product=<id>.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { createDocument } from "../actions";
import { documentTypes } from "../options";
import { DocumentForm } from "@/components/admin/document-form";

export const metadata: Metadata = { title: "New document · Admin · Service Portal" };

type Props = PageProps<"/admin/documents/new">;

export default function NewDocumentPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/documents" className="text-sm text-muted-foreground hover:underline">
        ← All documents
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New document</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewDocument searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function NewDocument({ searchParams }: { searchParams: Props["searchParams"] }) {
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
          The document will be linked to <strong className="text-foreground">{product.name}</strong> (all revisions).
          You can change links after saving.
        </p>
      )}
      <DocumentForm
        action={createDocument}
        types={types}
        withFile
        productId={product?.id}
        cancelHref={product ? `/admin/products/${product.id}` : "/admin/documents"}
        submitLabel="Upload and save"
      />
    </>
  );
}
