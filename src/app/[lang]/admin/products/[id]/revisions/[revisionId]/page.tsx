// Edit a revision: only the label, years, note and visibility. Images, specs, parts
// and documents are on the device; there a part or document can be marked as valid for this revision only.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteRevision, saveRevision } from "../../../actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { RevisionForm } from "@/components/admin/revision-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Edit revision", "Admin");

type Props = PageProps<"/[lang]/admin/products/[id]/revisions/[revisionId]">;

export default async function EditRevisionPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <EditRevision params={props.params} />
      </Suspense>
    </div>
  );
}

async function EditRevision({ params }: { params: Props["params"] }) {
  const t = await getT();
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
        {t("Revision {label}", { label: revision.label })}
      </h1>
      <RevisionForm
        key={revision.id}
        action={saveRevision.bind(null, product.id)}
        initial={revision}
        cancelHref={`/admin/products/${product.id}?tab=revisions`}
      />
      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">{t("Delete revision")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Deletes this revision permanently, together with the spare part rows ({parts}) and document links ({documents}) that apply only to it. To hide it from users but keep it, set Visibility to Archived.", {
            parts: revision._count.productParts,
            documents: revision._count.documentLinks,
          })}
        </p>
        <DeleteButton
          action={deleteRevision.bind(null, product.id, revision.id)}
          confirmText={t("Delete revision {label} of {name} permanently? This cannot be undone.", { label: revision.label, name: product.name })}
        />
      </section>
    </>
  );
}
