// Stranica jednog uređaja u admin panelu, po tabovima: podaci, slike, specifikacije,
// rezervni delovi, dokumenti i revizije. Tab je u adresi (?tab=parts), pa se link može poslati.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { attributeInputValue } from "@/lib/catalog/attributes";
import { LIFECYCLE_LABELS, yearRange } from "@/lib/catalog/product";
import { comparePositions } from "@/lib/parts/parts";
import { categoryPaths } from "../options";
import { deleteProduct, setProductStatus } from "../actions";
import { saveProductSpecs } from "@/app/admin/specifications/actions";
import { productSpecContext } from "@/app/admin/specifications/context";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/admin/delete-button";
import { ProductImages } from "@/components/admin/product-images";
import { ProductPartsTable } from "@/components/admin/product-parts-table";
import { ProductSpecsForm, type SpecField } from "@/components/admin/product-specs-form";
import { SingleImageField } from "@/components/admin/single-image-field";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import type { PublishStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Product · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const TABS = [
  { key: "details", label: "Details" },
  { key: "images", label: "Images" },
  { key: "specs", label: "Specifications" },
  { key: "parts", label: "Spare parts" },
  { key: "documents", label: "Documents" },
  { key: "revisions", label: "Revisions" },
] as const;
type Tab = (typeof TABS)[number]["key"];

type Props = PageProps<"/admin/products/[id]">;

export default function ProductPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
        ← All products
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Product params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Product({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await requireAdmin();
  const [{ id }, { tab: tabParam }] = await Promise.all([params, searchParams]);
  const tab: Tab = TABS.find((t) => t.key === tabParam)?.key ?? "details";

  const product = await db.productModel.findUnique({
    where: { id },
    include: {
      brand: { select: { name: true } },
      categoryLinks: { select: { categoryId: true, isPrimary: true } },
      revisions: { orderBy: [{ sortOrder: "asc" }, { label: "asc" }] },
      createdBy: { select: { username: true } },
      updatedBy: { select: { username: true } },
      _count: { select: { images: true, parts: true, documentLinks: true, revisions: true } },
    },
  });
  if (!product) notFound();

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

  const counts: Partial<Record<Tab, number>> = {
    images: product._count.images,
    parts: product._count.parts,
    documents: product._count.documentLinks,
    revisions: product._count.revisions,
  };
  const revisions = product.revisions.map((r) => ({ id: r.id, label: r.label }));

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
        <p className="-mt-3 text-sm text-muted-foreground">Draft: users don&apos;t see this product until you publish it.</p>
      )}

      <nav aria-label="Product sections" className="flex flex-wrap gap-1 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "details" ? `/admin/products/${product.id}` : `/admin/products/${product.id}?tab=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              t.key === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {counts[t.key] !== undefined && <span className="ml-1.5 text-xs text-muted-foreground">{counts[t.key]}</span>}
          </Link>
        ))}
      </nav>

      {tab === "details" && <DetailsTab product={product} />}
      {tab === "images" && <ImagesTab productId={product.id} coverFileId={product.coverFileId} />}
      {tab === "specs" && <SpecsTab productId={product.id} />}
      {tab === "parts" && <PartsTab productId={product.id} revisions={revisions} />}
      {tab === "documents" && <DocumentsTab productId={product.id} />}
      {tab === "revisions" && <RevisionsTab productId={product.id} revisions={product.revisions} />}
    </>
  );
}

async function DetailsTab({
  product,
}: {
  product: {
    id: string;
    name: string;
    modelDesignation: string;
    articleNumber: string;
    oemDesignation: string | null;
    oemManufacturer: string | null;
    ean: string | null;
    description: string | null;
    lifecycleStatus: keyof typeof LIFECYCLE_LABELS;
    updatedAt: Date;
    brand: { name: string };
    updatedBy: { username: string } | null;
    categoryLinks: { categoryId: string; isPrimary: boolean }[];
    _count: { revisions: number };
  };
}) {
  const paths = await categoryPaths();
  // Glavna kategorija prva.
  const links = [...product.categoryLinks].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary),
  );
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
  return (
    <>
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

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete product</h2>
        <p className="text-sm text-muted-foreground">
          Deletes the product with its images, specifications, spare part list and {product._count.revisions} revisions
          permanently. Its documents and the spare parts themselves stay. To hide it from users but keep it, archive it
          instead.
        </p>
        <DeleteButton
          action={deleteProduct.bind(null, product.id)}
          confirmText={`Delete ${product.name} permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}

async function ImagesTab({ productId, coverFileId }: { productId: string; coverFileId: string | null }) {
  const images = await db.productImage.findMany({
    where: { productModelId: productId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, fileId: true, alt: true, isPrimary: true },
  });
  return (
    <>
      <SingleImageField
        owner={{ kind: "ProductModel", id: productId }}
        fileId={coverFileId}
        title="Cover image"
        description="Shown in product lists and first on the product page. Without it, the main gallery image is used."
        ratio="product"
      />
      <div className="border-t pt-6">
        <ProductImages productId={productId} images={images} />
      </div>
    </>
  );
}

async function SpecsTab({ productId }: { productId: string }) {
  const [definitions, values] = await Promise.all([
    productSpecContext(productId),
    db.attributeValue.findMany({ where: { productModelId: productId } }),
  ]);
  const valueByDefinition = new Map(values.map((v) => [v.attributeDefinitionId, v]));
  const fields: SpecField[] = (definitions ?? []).map((d) => ({
    id: d.id,
    label: d.label,
    dataType: d.dataType,
    unit: d.unit,
    options: d.options,
    required: d.required,
    categoryName: d.category.name,
    value: attributeInputValue(d, valueByDefinition.get(d.id)),
  }));
  return (
    <section className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Fields come from the product&apos;s categories. Add or change fields on the category page.
      </p>
      {fields.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          The product&apos;s categories have no specification fields yet.
        </p>
      ) : (
        <ProductSpecsForm action={saveProductSpecs.bind(null, productId)} fields={fields} />
      )}
    </section>
  );
}

async function PartsTab({ productId, revisions }: { productId: string; revisions: { id: string; label: string }[] }) {
  const rows = await db.productPart.findMany({
    where: { productModelId: productId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      position: true,
      quantity: true,
      notes: true,
      productRevisionId: true,
      part: {
        select: {
          id: true,
          partNumber: true,
          name: true,
          status: true,
          replacedBy: { select: { id: true, partNumber: true } },
        },
      },
    },
  });
  // Redosled kao na crtežu (po poziciji); redovi bez pozicije na kraju, redom unosa.
  const sorted = [...rows].sort((a, b) =>
    a.position && b.position ? comparePositions(a.position, b.position) : Number(!a.position) - Number(!b.position),
  );
  return (
    <section className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Type a part number in the last row and click Add. If the part does not exist yet, enter its name too and it is
        created. Choose a revision only if the part applies to that revision alone.
      </p>
      <ProductPartsTable productId={productId} rows={sorted} revisions={revisions} />
    </section>
  );
}

async function DocumentsTab({ productId }: { productId: string }) {
  const links = await db.documentLink.findMany({
    where: { productModelId: productId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      productRevision: { select: { label: true } },
      document: { select: { id: true, title: true, publishStatus: true, type: { select: { name: true } } } },
    },
  });
  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">Manuals and other files shown on this product&apos;s page.</p>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin/documents/new?product=${productId}`}>+ Document</Link>
        </Button>
      </div>
      {links.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No documents yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border text-sm">
          {links.map((link) => (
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
  );
}

function RevisionsTab({
  productId,
  revisions,
}: {
  productId: string;
  revisions: {
    id: string;
    label: string;
    yearFrom: number | null;
    yearTo: number | null;
    lifecycleStatus: keyof typeof LIFECYCLE_LABELS;
    publishStatus: PublishStatus;
  }[];
}) {
  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Optional. A revision is a label for a technical version, e.g. &quot;until 2021&quot; and &quot;2022+&quot;.
          Spare parts and documents can be marked to apply to one revision only.
        </p>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin/products/${productId}/revisions/new`}>+ Revision</Link>
        </Button>
      </div>
      {revisions.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No revisions.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Label</th>
                <th className="px-4 py-3 font-medium">Years</th>
                <th className="px-4 py-3 font-medium">Lifecycle</th>
                <th className="px-4 py-3 font-medium">Visibility</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {revisions.map((revision) => (
                <tr key={revision.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/products/${productId}/revisions/${revision.id}`} className="font-medium hover:underline">
                      {revision.label}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{yearRange(revision.yearFrom, revision.yearTo) || "—"}</td>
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
  );
}
