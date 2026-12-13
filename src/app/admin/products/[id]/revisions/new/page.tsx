import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { saveRevision } from "../../../actions";
import { RevisionForm } from "@/components/admin/revision-form";

export const metadata: Metadata = { title: "New revision · Admin · Service Portal" };

export default function NewRevisionPage(props: PageProps<"/admin/products/[id]/revisions/new">) {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewRevision params={props.params} />
      </Suspense>
    </div>
  );
}

async function NewRevision({ params }: { params: PageProps<"/admin/products/[id]/revisions/new">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const product = await db.productModel.findUnique({
    where: { id },
    select: { id: true, name: true, _count: { select: { revisions: true } } },
  });
  if (!product) notFound();

  return (
    <>
      <Link href={`/admin/products/${product.id}`} className="text-sm text-muted-foreground hover:underline">
        ← {product.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New revision of {product.name}</h1>
      <RevisionForm
        key={product.id}
        action={saveRevision.bind(null, product.id)}
        initial={{ sortOrder: product._count.revisions }}
        cancelHref={`/admin/products/${product.id}`}
      />
    </>
  );
}
