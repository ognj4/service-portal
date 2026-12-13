// Izmena revizije: samo oznaka, godine, napomena i vidljivost. Slike, specifikacije, delovi
// i dokumenti su na uređaju; tamo se deo ili dokument može označiti da važi samo za ovu reviziju.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteRevision, saveRevision } from "../../../actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { RevisionForm } from "@/components/admin/revision-form";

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
      _count: { select: { productParts: true, documentLinks: true } },
    },
  });
  if (!revision) notFound();
  const product = revision.productModel;

  return (
    <>
      <Link href={`/admin/products/${product.id}?tab=revisions`} className="text-sm text-muted-foreground hover:underline">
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
        cancelHref={`/admin/products/${product.id}?tab=revisions`}
      />
      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete revision</h2>
        <p className="text-sm text-muted-foreground">
          Deletes this revision permanently, together with {revision._count.productParts} spare part rows and{" "}
          {revision._count.documentLinks} document links that apply only to it. To hide it from users but keep it, set
          Visibility to Archived.
        </p>
        <DeleteButton
          action={deleteRevision.bind(null, product.id, revision.id)}
          confirmText={`Delete revision ${revision.label} of ${product.name} permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
