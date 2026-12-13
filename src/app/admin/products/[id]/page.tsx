// Stranica jednog uređaja u admin panelu: podaci, kategorije, revizije, objava i brisanje.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { LIFECYCLE_LABELS, yearRange } from "@/lib/catalog/product";
import { categoryPaths } from "../options";
import { deleteProduct, setProductStatus } from "../actions";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/admin/delete-button";
import { SingleImageField } from "@/components/admin/single-image-field";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import type { PublishStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Product · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function ProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
        ← All products
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Product params={props.params} />
      </Suspense>
    </div>
  );
}

async function Product({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const [product, paths] = await Promise.all([
    db.productModel.findUnique({
      where: { id },
      include: {
        brand: { select: { name: true } },
        categoryLinks: { select: { categoryId: true, isPrimary: true } },
        revisions: {
          orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
          include: { _count: { select: { images: true } } },
        },
        documentLinks: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            productRevision: { select: { label: true } },
            document: { select: { id: true, title: true, publishStatus: true, type: { select: { name: true } } } },
          },
        },
        createdBy: { select: { username: true } },
        updatedBy: { select: { username: true } },
      },
    }),
    categoryPaths(),
  ]);
  if (!product) notFound();

  // Glavna kategorija prva.
  const links = [...product.categoryLinks].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

  const details: [string, React.ReactNode][] = [
    ["Brand", product.brand.name],
    ["Model designation", product.modelDesignation],
    ["Article number", <span key="a" className="font-mono">{product.articleNumber}</span>],
    ["OEM designation", product.oemDesignation ?? "—"],
    ["OEM manufacturer", product.oemManufacturer ?? "—"],
    ["EAN", product.ean ?? "—"],
    ["Lifecycle", LIFECYCLE_LABELS[product.lifecycleStatus]],
    [
      "Last change",
      `${dateTime.format(product.updatedAt)}${product.updatedBy ? ` by ${product.updatedBy.username}` : ""}`,
    ],
  ];

  const statusButtons: { status: PublishStatus; label: string; variant: "default" | "outline" }[] =
    product.publishStatus === "PUBLISHED"
      ? [
          { status: "DRAFT", label: "Unpublish", variant: "outline" },
          { status: "ARCHIVED", label: "Archive", variant: "outline" },
        ]
      : product.publishStatus === "DRAFT"
        ? [
            { status: "PUBLISHED", label: "Publish", variant: "default" },
            { status: "ARCHIVED", label: "Archive", variant: "outline" },
          ]
        : [{ status: "DRAFT", label: "Restore as draft", variant: "outline" }];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{product.name}</h1>
        <PublishStatusBadge status={product.publishStatus} />
        <div className="ml-auto flex flex-wrap gap-2">
          {statusButtons.map((button) => (
            <form key={button.status} action={setProductStatus.bind(null, product.id, button.status)}>
              <Button type="submit" variant={button.variant} size="sm">
                {button.label}
              </Button>
            </form>
          ))}
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/products/${product.id}/edit`}>Edit</Link>
          </Button>
        </div>
      </div>
      {product.publishStatus === "DRAFT" && (
        <p className="text-sm text-muted-foreground">Draft: users don&apos;t see this product until you publish it.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <dl className="grid content-start gap-x-6 gap-y-2 rounded-xl border p-6 text-sm sm:grid-cols-[auto_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid content-start gap-2 rounded-xl border p-6 text-sm">
          <h2 className="font-medium">Categories</h2>
          <ul className="grid gap-1">
            {links.map((link) => (
              <li key={link.categoryId}>
                {paths.get(link.categoryId)}
                {link.isPrimary && <span className="ml-2 text-xs text-muted-foreground">(main)</span>}
              </li>
            ))}
          </ul>
          {product.description && (
            <>
              <h2 className="mt-4 font-medium">Description</h2>
              <p className="whitespace-pre-line text-muted-foreground">{product.description}</p>
            </>
          )}
        </div>
      </div>

      <SingleImageField
        owner={{ kind: "ProductModel", id: product.id }}
        fileId={product.coverFileId}
        title="Cover image"
        description="Shown in product lists and first on the product page. Without it, the main image of the first revision is used."
        ratio="product"
      />

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Revisions</h2>
            <p className="text-sm text-muted-foreground">
              Technical versions by year, e.g. &quot;until 2021&quot; and &quot;2022+&quot;. Open a revision to add its
              images.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/products/${product.id}/revisions/new`}>+ Revision</Link>
          </Button>
        </div>
        {product.revisions.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No revisions yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Label</th>
                  <th className="px-4 py-3 font-medium">Years</th>
                  <th className="px-4 py-3 font-medium">Images</th>
                  <th className="px-4 py-3 font-medium">Lifecycle</th>
                  <th className="px-4 py-3 font-medium">Visibility</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {product.revisions.map((revision) => (
                  <tr key={revision.id}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/products/${product.id}/revisions/${revision.id}`}
                        className="font-medium hover:underline"
                      >
                        {revision.label}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{yearRange(revision.yearFrom, revision.yearTo) || "—"}</td>
                    <td className="px-4 py-3">{revision._count.images}</td>
                    <td className="px-4 py-3">{LIFECYCLE_LABELS[revision.lifecycleStatus]}</td>
                    <td className="px-4 py-3">
                      <PublishStatusBadge status={revision.publishStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Documents</h2>
            <p className="text-sm text-muted-foreground">Manuals and other files shown on this product&apos;s page.</p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/documents/new?product=${product.id}`}>+ Document</Link>
          </Button>
        </div>
        {product.documentLinks.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No documents yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {product.documentLinks.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={`/admin/documents/${link.document.id}`} className="font-medium hover:underline">
                  {link.document.title}
                </Link>
                <span className="text-muted-foreground">
                  {link.document.type.name} ·{" "}
                  {link.productRevision ? `revision ${link.productRevision.label} only` : "all revisions"}
                </span>
                <span className="ml-auto">
                  <PublishStatusBadge status={link.document.publishStatus} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete product</h2>
        <p className="text-sm text-muted-foreground">
          Deletes the product with all its revisions permanently. Its documents stay, only their links to it are removed. To hide it from users but keep it, archive it
          instead.
        </p>
        <DeleteButton
          action={deleteProduct.bind(null, product.id)}
          confirmText={`Delete ${product.name} and its ${product.revisions.length} revisions permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
