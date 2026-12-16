// Stranica jednog uređaja u admin panelu, po tabovima: podaci, slike, specifikacije,
// rezervni delovi, crteži, dokumenti i revizije. Tab je u adresi (?tab=parts), pa se link može poslati.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { attributeInputValue } from "@/lib/catalog/attributes";
import { LIFECYCLE_LABELS, yearRange } from "@/lib/catalog/product";
import { comparePositions, rowsForDrawing } from "@/lib/parts/parts";
import { mappingReport } from "@/lib/drawings/positions";
import { categoryPaths } from "../options";
import { deleteProduct, setProductStatus } from "../actions";
import { createDrawing, deleteDrawing, updateDrawing } from "../drawing-actions";
import { addCompatibleParts, removeCompatiblePart } from "../compatibility-actions";
import { checkProductPartsFile, runProductPartsFile } from "../parts-import-actions";
import { saveProductSpecs } from "@/app/[lang]/admin/specifications/actions";
import { productSpecContext } from "@/app/[lang]/admin/specifications/context";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/admin/delete-button";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { DrawingForm } from "@/components/admin/drawing-form";
import { ProductImages } from "@/components/admin/product-images";
import { ProductPartsTable } from "@/components/admin/product-parts-table";
import { CompatibleParts } from "@/components/admin/compatible-parts";
import { ImportForm } from "@/components/admin/import-form";
import { ProductSpecsForm, type SpecField } from "@/components/admin/product-specs-form";
import { SingleImageField } from "@/components/admin/single-image-field";
import { PublishStatusBadge } from "@/components/admin/publish-status-badge";
import type { PublishStatus } from "@/generated/prisma/enums";
import { getT, pageMetadata } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";

export const generateMetadata = () => pageMetadata("Product", "Admin");

const DATE_TIME = { dateStyle: "medium", timeStyle: "short" } as const;

const TABS = [
  { key: "details", label: "Details" },
  { key: "images", label: "Images" },
  { key: "specs", label: "Specifications" },
  { key: "parts", label: "Spare parts" },
  { key: "drawings", label: "Drawings" },
  { key: "documents", label: "Documents" },
  { key: "revisions", label: "Revisions" },
] as const satisfies readonly { key: string; label: MessageKey }[];
type Tab = (typeof TABS)[number]["key"];

type Props = PageProps<"/[lang]/admin/products/[id]">;

export default async function ProductPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">
        {t("← All products")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Product params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Product({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const t = await getT();
  await requireAdmin();
  const [{ id }, { tab: tabParam }] = await Promise.all([params, searchParams]);
  const tab: Tab = TABS.find((item) => item.key === tabParam)?.key ?? "details";

  const product = await db.productModel.findUnique({
    where: { id },
    include: {
      brand: { select: { name: true } },
      categoryLinks: { select: { categoryId: true, isPrimary: true } },
      revisions: { orderBy: [{ sortOrder: "asc" }, { label: "asc" }] },
      createdBy: { select: { username: true } },
      updatedBy: { select: { username: true } },
      _count: { select: { images: true, parts: true, drawings: true, documentLinks: true, revisions: true } },
    },
  });
  if (!product) notFound();

  const statusButtons: { status: PublishStatus; label: MessageKey; variant: "default" | "outline" }[] =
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
    drawings: product._count.drawings,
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
                {t(button.label)}
              </Button>
            </form>
          ))}
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/products/${product.id}/edit`}>{t("Edit")}</Link>
          </Button>
        </div>
      </div>
      {product.publishStatus === "DRAFT" && (
        <p className="-mt-3 text-sm text-muted-foreground">{t("Draft: users don't see this product until you publish it.")}</p>
      )}

      <nav aria-label={t("Product sections")} className="flex flex-wrap gap-1 border-b">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={item.key === "details" ? `/admin/products/${product.id}` : `/admin/products/${product.id}?tab=${item.key}`}
            aria-current={item.key === tab ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              item.key === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t(item.label)}
            {counts[item.key] !== undefined && <span className="ml-1.5 text-xs text-muted-foreground">{counts[item.key]}</span>}
          </Link>
        ))}
      </nav>

      {tab === "details" && <DetailsTab product={product} />}
      {tab === "images" && <ImagesTab productId={product.id} coverFileId={product.coverFileId} />}
      {tab === "specs" && <SpecsTab productId={product.id} />}
      {tab === "parts" && <PartsTab productId={product.id} revisions={revisions} />}
      {tab === "drawings" && <DrawingsTab productId={product.id} revisions={revisions} />}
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
  const t = await getT();
  const paths = await categoryPaths();
  // Glavna kategorija prva.
  const links = [...product.categoryLinks].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary),
  );
  const details: [MessageKey, React.ReactNode][] = [
    ["Brand", product.brand.name],
    ["Model designation", product.modelDesignation],
    ["Article number", <span key="a" className="font-mono">{product.articleNumber}</span>],
    ["OEM designation", product.oemDesignation ?? "—"],
    ["OEM manufacturer", product.oemManufacturer ?? "—"],
    ["EAN", product.ean ?? "—"],
    ["Lifecycle", t(LIFECYCLE_LABELS[product.lifecycleStatus])],
    [
      "Last change",
      product.updatedBy
        ? t("{date} by {user}", { date: t.date(product.updatedAt, DATE_TIME), user: product.updatedBy.username })
        : t.date(product.updatedAt, DATE_TIME),
    ],
  ];
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <dl className="grid content-start gap-x-6 gap-y-2 rounded-xl border p-6 text-sm sm:grid-cols-[auto_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{t(label)}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid content-start gap-2 rounded-xl border p-6 text-sm">
          <h2 className="font-medium">{t("Categories")}</h2>
          <ul className="grid gap-1">
            {links.map((link) => (
              <li key={link.categoryId}>
                {paths.get(link.categoryId)}
                {link.isPrimary && <span className="ml-2 text-xs text-muted-foreground">{t("(main)")}</span>}
              </li>
            ))}
          </ul>
          {product.description && (
            <>
              <h2 className="mt-4 font-medium">{t("Description")}</h2>
              <p className="whitespace-pre-line text-muted-foreground">{product.description}</p>
            </>
          )}
        </div>
      </div>

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">{t("Delete product")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Deletes the product with its images, specifications, spare part list and revisions ({count}) permanently. Its documents and the spare parts themselves stay. To hide it from users but keep it, archive it instead.", { count: product._count.revisions })}
        </p>
        <DeleteButton
          action={deleteProduct.bind(null, product.id)}
          confirmText={t("Delete {name} permanently? This cannot be undone.", { name: product.name })}
        />
      </section>
    </>
  );
}

async function ImagesTab({ productId, coverFileId }: { productId: string; coverFileId: string | null }) {
  const t = await getT();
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
        title={t("Cover image")}
        description={t("Shown in product lists and first on the product page. Without it, the main gallery image is used.")}
        ratio="product"
      />
      <div className="border-t pt-6">
        <ProductImages productId={productId} images={images} />
      </div>
    </>
  );
}

async function SpecsTab({ productId }: { productId: string }) {
  const t = await getT();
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
        {t("Fields come from the product's categories. Add or change fields on the category page.")}
      </p>
      {fields.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {t("The product's categories have no specification fields yet.")}
        </p>
      ) : (
        <ProductSpecsForm action={saveProductSpecs.bind(null, productId)} fields={fields} />
      )}
    </section>
  );
}

async function PartsTab({ productId, revisions }: { productId: string; revisions: { id: string; label: string }[] }) {
  const t = await getT();
  const drawings = await db.drawing.findMany({
    where: { productModelId: productId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true },
  });
  const rows = await db.productPart.findMany({
    where: { productModelId: productId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      position: true,
      quantity: true,
      notes: true,
      productRevisionId: true,
      drawingId: true,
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
  const compatible = await db.partCompatibility.findMany({
    where: { productModelId: productId },
    orderBy: { part: { partNumber: "asc" } },
    select: { part: { select: { id: true, partNumber: true, name: true, status: true } } },
  });
  const inList = new Set(rows.map((r) => r.part.id));
  // Redosled kao na crtežu (po poziciji); redovi bez pozicije na kraju, redom unosa.
  const sorted = [...rows].sort((a, b) =>
    a.position && b.position ? comparePositions(a.position, b.position) : Number(!a.position) - Number(!b.position),
  );
  return (
    <section className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        {t("Type a part number in the last row and click Add. If the part does not exist yet, enter its name too and it is created. Choose a revision only if the part applies to that revision alone.")}
        {drawings.length > 1 && ` ${t("Choose the drawing the part is shown on.")}`}
      </p>
      <ProductPartsTable productId={productId} rows={sorted} revisions={revisions} drawings={drawings} />
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">{t("Import parts from Excel")}</summary>
        <div className="mt-3 grid gap-3">
          <p className="text-muted-foreground">
            {t("All rows of the file are added to this device. A part that already exists is linked as it is; only OEM part number and OEM manufacturer are written to it when filled in. A new part is created when Part name is filled in and also appears in the list of all spare parts. Code RS, Code BA and Code SI link the part to the webshop of that country.")}{" "}
            {t("In the Drawing column write the title of one of this device's drawings and the part is put on that drawing.")}
          </p>
          <p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download from a route handler, not a page */}
            <a href="/admin/import/template?for=product-parts" className="font-medium text-primary underline-offset-4 hover:underline">
              {t("Download the Excel template")}
            </a>{" "}
            <span className="text-muted-foreground">{t("(columns: Position, Part number, Part name, Quantity, Notes, Revision, Drawing, OEM part number, OEM manufacturer, Code RS, Code BA, Code SI).")}</span>
          </p>
          <ImportForm
            check={checkProductPartsFile.bind(null, productId)}
            run={runProductPartsFile.bind(null, productId)}
            replaceLabel="Replace the whole parts list"
            replaceHelp="Rows of this device that are not in the file are removed and the order follows the file. Without this, rows are only added or updated."
          />
        </div>
      </details>
      <div className="mt-6 grid gap-2 border-t pt-6">
        <h2 className="text-lg font-semibold">{t("Other compatible parts")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Parts that also fit this device but are not in its parts list (no position on the drawing). Users see them on the device page and can find them with the device filter in the parts list.")}
        </p>
        <CompatibleParts
          rows={compatible.map(({ part }) => ({ ...part, inPartsList: inList.has(part.id) }))}
          addAction={addCompatibleParts.bind(null, productId)}
          removeAction={removeCompatiblePart.bind(null, productId)}
        />
      </div>
    </section>
  );
}

async function DrawingsTab({ productId, revisions }: { productId: string; revisions: { id: string; label: string }[] }) {
  const t = await getT();
  const [drawings, rows] = await Promise.all([
    db.drawing.findMany({
      where: { productModelId: productId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { productRevision: { select: { label: true } } },
    }),
    db.productPart.findMany({
      where: { productModelId: productId },
      select: { position: true, drawingId: true, productRevisionId: true },
    }),
  ]);
  return (
    <section className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        {t("Interactive exploded views (SVG). Numbers on the drawing that match the Pos. column of the spare parts table become clickable for users. With more than one drawing, choose each part's drawing in the spare parts table.")}{" "}
        {t("PDF drawings go to")}{" "}
        <Link href={`/admin/products/${productId}?tab=documents`} className="underline">
          {t("Documents")}
        </Link>{" "}
        {t("as type Exploded view.")}
      </p>
      {drawings.map((drawing) => {
        // Delovi ovog crteža (i revizije crteža, ako je crtež samo za jednu reviziju).
        const own = rowsForDrawing(rows, drawing.id, drawings.length).filter(
          (r) => !drawing.productRevisionId || !r.productRevisionId || r.productRevisionId === drawing.productRevisionId,
        );
        const report = mappingReport(drawing.svgPositions, own.map((r) => r.position));
        const positioned = new Set(own.map((r) => r.position?.trim().toLowerCase()).filter(Boolean)).size;
        const indicators: [MessageKey, boolean, string][] = [
          [
            "Interactive mapping",
            positioned > 0 && report.missing.length === 0,
            t("{found} of {total} positions found", { found: positioned - report.missing.length, total: positioned }),
          ],
          ["Spare parts list", own.length > 0, t.n(own.length, "{n} parts")],
        ];
        return (
          <article key={drawing.id} className="grid gap-4 rounded-xl border p-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold">{drawing.title}</h2>
              <span className="text-sm text-muted-foreground">
                {drawing.productRevision ? t("revision {label} only", { label: drawing.productRevision.label }) : t("all revisions")}
              </span>
              <form action={deleteDrawing.bind(null, drawing.id)} className="ml-auto">
                <ConfirmButton variant="ghost" size="sm" confirmText={t("Delete drawing {title}? Its parts stay in the table.", { title: drawing.title })}>
                  {t("Delete")}
                </ConfirmButton>
              </form>
            </div>

            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {indicators.map(([label, ok, text]) => (
                <li key={label} className={cn("rounded-lg border px-3 py-2", ok ? "border-green-600/30 bg-green-600/5" : "bg-muted/40")}>
                  <div className="font-medium">
                    <span aria-hidden className={ok ? "text-green-700" : "text-muted-foreground"}>{ok ? "✓" : "○"}</span> {t(label)}
                  </div>
                  <div className="text-muted-foreground">{text}</div>
                </li>
              ))}
            </ul>

            {(report.missing.length > 0 || report.unused.length > 0) && (
              <div className="grid gap-1 rounded-lg bg-amber-500/10 px-4 py-3 text-sm">
                {report.missing.length > 0 && (
                  <p>
                    <span className="font-medium">{t("Not found on the drawing:")}</span> {report.missing.join(", ")}
                  </p>
                )}
                {report.unused.length > 0 && (
                  <p>
                    <span className="font-medium">{t("Numbers on the drawing without a part:")}</span> {report.unused.join(", ")}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
              {/* eslint-disable-next-line @next/next/no-img-element -- crtež sa zaštićene adrese, bez optimizacije */}
              <img src={`/api/files/${drawing.svgFileId}`} alt={drawing.title} className="aspect-[4/3] w-full rounded-lg border bg-white object-contain" />
              <details className="self-start rounded-lg border px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium">{t("Edit drawing")}</summary>
                <div className="pt-4">
                  <DrawingForm
                    action={updateDrawing.bind(null, drawing.id)}
                    initial={{
                      title: drawing.title,
                      titleEn: drawing.titleEn,
                      titleSl: drawing.titleSl,
                      revisionId: drawing.productRevisionId ?? "",
                    }}
                    revisions={revisions}
                    hasSvg
                    submitLabel={t("Save")}
                  />
                </div>
              </details>
            </div>
          </article>
        );
      })}
      <section className="grid gap-3 rounded-xl border border-dashed p-5">
        <h2 className="font-medium">{t("Add drawing")}</h2>
        <DrawingForm action={createDrawing.bind(null, productId)} revisions={revisions} submitLabel={t("Add drawing")} />
      </section>
    </section>
  );
}

async function DocumentsTab({ productId }: { productId: string }) {
  const t = await getT();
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{t("Manuals and other files shown on this product's page.")}</p>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin/documents/new?product=${productId}`}>{t("+ Document")}</Link>
        </Button>
      </div>
      {links.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("No documents yet.")}</p>
      ) : (
        <ul className="divide-y rounded-xl border text-sm">
          {links.map((link) => (
            <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Link href={`/admin/documents/${link.document.id}`} className="font-medium hover:underline">
                {link.document.title}
              </Link>
              <span className="text-muted-foreground">
                {link.document.type.name} ·{" "}
                {link.productRevision ? t("revision {label} only", { label: link.productRevision.label }) : t("all revisions")}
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

async function RevisionsTab({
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
  const t = await getT();
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {t("Optional. A revision is a label for a technical version, e.g. \"until 2021\" and \"2022+\". Spare parts and documents can be marked to apply to one revision only.")}
        </p>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin/products/${productId}/revisions/new`}>{t("+ Revision")}</Link>
        </Button>
      </div>
      {revisions.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{t("No revisions.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("Label")}</th>
                <th className="px-4 py-3 font-medium">{t("Years")}</th>
                <th className="px-4 py-3 font-medium">{t("Lifecycle")}</th>
                <th className="px-4 py-3 font-medium">{t("Visibility")}</th>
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
                  <td className="px-4 py-3">{t.raw(yearRange(revision.yearFrom, revision.yearTo)) || "—"}</td>
                  <td className="px-4 py-3">{t(LIFECYCLE_LABELS[revision.lifecycleStatus])}</td>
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
