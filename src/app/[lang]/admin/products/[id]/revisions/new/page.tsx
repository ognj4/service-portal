import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { saveRevision } from "../../../actions";
import { RevisionForm } from "@/components/admin/revision-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New revision", "Admin");

export default async function NewRevisionPage(props: PageProps<"/[lang]/admin/products/[id]/revisions/new">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewRevision params={props.params} />
      </Suspense>
    </div>
  );
}

async function NewRevision({ params }: { params: PageProps<"/[lang]/admin/products/[id]/revisions/new">["params"] }) {
  const t = await getT();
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
      <h1 className="text-2xl font-semibold tracking-tight">{t("New revision of {name}", { name: product.name })}</h1>
      <RevisionForm
        key={product.id}
        action={saveRevision.bind(null, product.id)}
        initial={{ sortOrder: product._count.revisions }}
        cancelHref={`/admin/products/${product.id}`}
      />
    </>
  );
}
