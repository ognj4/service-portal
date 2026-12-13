import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteRevision, saveRevision } from "../../../actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { RevisionForm } from "@/components/admin/revision-form";
import { RevisionImages } from "@/components/admin/revision-images";

export const metadata: Metadata = { title: "Edit revision · Admin · Service Portal" };

type Props = PageProps<"/admin/products/[id]/revisions/[revisionId]">;

export default function EditRevisionPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <EditRevision params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditRevision({ params }: { params: Props["params"] }) {
  await requireAdmin();
  const { id, revisionId } = await params;
  const revision = await db.productRevision.findFirst({
    where: { id: revisionId, productModelId: id },
    include: {
      productModel: { select: { id: true, name: true } },
      images: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, fileId: true, alt: true, isPrimary: true },
      },
    },
  });
  if (!revision) notFound();
  const product = revision.productModel;

  return (
    <>
      <Link href={`/admin/products/${product.id}`} className="text-sm text-muted-foreground hover:underline">
        ← {product.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        <span className="text-muted-foreground">{product.name} › </span>
        Revision {revision.label}
      </h1>
      <RevisionForm
        key={revision.id}
        action={saveRevision.bind(null, product.id)}
        initial={revision}
        cancelHref={`/admin/products/${product.id}`}
      />
      <RevisionImages productId={product.id} revisionId={revision.id} images={revision.images} />
      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete revision</h2>
        <p className="text-sm text-muted-foreground">
          Deletes this revision and its images permanently. To hide it from users but keep it, set Visibility to Archived.
        </p>
        <DeleteButton
          action={deleteRevision.bind(null, product.id, revision.id)}
          confirmText={`Delete revision ${revision.label} of ${product.name} permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
