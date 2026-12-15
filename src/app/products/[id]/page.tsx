// Stranica uređaja za korisnike: podaci, slike, specifikacije, dokumenti i rezervni delovi.
// Revizija je samo oznaka: izborom revizije (?rev=...) filtriraju se delovi, crteži i dokumenti.
// Link je čitljiv (/products/<brend>-<šifra>-<naziv>); stari linkovi preusmeravaju na trenutni.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { AlignLeft, History, Info, ListChecks } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ImageGallery } from "@/components/catalog/image-gallery";
import { SectionTitle } from "@/components/catalog/section-title";
import { ProductDocuments } from "@/components/catalog/product-documents";
import { ProductParts } from "@/components/catalog/product-parts";
import { CompatiblePartsList } from "@/components/catalog/compatible-parts";
import { ServiceInfoList, SERVICE_INFO_ITEM_SELECT } from "@/components/catalog/service-info-list";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { RecentlyViewedSidebar } from "@/components/catalog/recently-viewed-sidebar";
import { isFavorite, recordView } from "@/lib/catalog/personal";
import { shopLinksForParts } from "@/lib/webshops/queries";
import { requireUser } from "@/lib/auth/dal";
import { ancestorChain, applicableDefinitions, formatAttributeValue } from "@/lib/catalog/attributes";
import { categorySlugPath, visibleCategoryIds } from "@/lib/catalog/browse";
import { LIFECYCLE_LABELS, yearRange } from "@/lib/catalog/product";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { findProductByLink, redirectToCurrentLink } from "@/lib/catalog/link-lookup";
import { productPath } from "@/lib/catalog/links";
import { linksForRevision } from "@/lib/documents/documents";
import { rowsForRevision } from "@/lib/parts/parts";
import { PUBLIC_SERVICE_INFO } from "@/lib/service-info/service-info";
import { db } from "@/lib/db";
import { getObjectBytes } from "@/lib/storage/storage";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Device · Service Portal" };

type Props = PageProps<"/products/[id]">;

export default function ProductPage(props: Props) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 py-8">
        <main className="grid min-w-0 flex-1 content-start gap-6">
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
            <Product params={props.params} searchParams={props.searchParams} />
          </Suspense>
        </main>
        <Suspense>
          <ProductSidebar params={props.params} />
        </Suspense>
      </div>
    </div>
  );
}

// Bočni panel sa nedavno gledanim uređajima (samo širok ekran); trenutni uređaj je označen.
async function ProductSidebar({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const product = await findProductByLink(id);
  return <RecentlyViewedSidebar currentId={product?.id} />;
}

async function Product({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const user = await requireUser();
  const [{ id: param }, query] = await Promise.all([params, searchParams]);
  const { rev } = query;
  const found = await findProductByLink(param);
  if (!found) notFound();

  const product = await db.productModel.findFirst({
    where: { id: found.id, ...PUBLIC_PRODUCT },
    include: {
      brand: { select: { name: true, slug: true } },
      categoryLinks: { select: { categoryId: true, isPrimary: true } },
      revisions: {
        where: { publishStatus: "PUBLISHED" },
        orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
        select: { id: true, label: true, yearFrom: true, yearTo: true, notes: true, lifecycleStatus: true },
      },
    },
  });
  if (!product) notFound();
  redirectToCurrentLink("/products", param, product, query);
  const path = productPath(product);
  // Istorija gledanja se beleži posle slanja stranice, da ne usporava prikaz.
  after(() => recordView(user.id, product.id));
  const favorite = await isFavorite(user.id, product.id);

  const revision = product.revisions.find((r) => r.id === rev) ?? null;
  const categoryIds = [...product.categoryLinks]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((l) => l.categoryId);

  const publishedRevision = { OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" as const } }] };
  const [categories, images, values, documentLinks, partRows, drawingRows, serviceInfoLinks, compatibleRows] = await Promise.all([
    db.category.findMany({
      where: { brandId: product.brandId },
      select: { id: true, parentId: true, slug: true, name: true, sortOrder: true, status: true },
    }),
    db.productImage.findMany({
      where: { productModelId: product.id },
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
      select: { id: true, fileId: true, alt: true },
    }),
    db.attributeValue.findMany({
      where: { productModelId: product.id },
      select: { attributeDefinitionId: true, valueText: true, valueNumber: true, valueBoolean: true },
    }),
    // Dokumenti: samo objavljeni, sa svim verzijama (prva je trenutna).
    db.documentLink.findMany({
      where: {
        productModelId: product.id,
        document: { publishStatus: "PUBLISHED" },
        OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" } }],
      },
      select: {
        documentId: true,
        productRevisionId: true,
        document: {
          select: {
            id: true,
            title: true,
            description: true,
            languages: true,
            type: { select: { name: true, sortOrder: true } },
            versions: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                versionLabel: true,
                issueDate: true,
                file: { select: { id: true, mimeType: true, sizeBytes: true } },
              },
            },
          },
        },
      },
    }),
    // Rezervni delovi: redovi za sve revizije i redovi objavljenih revizija.
    db.productPart.findMany({
      where: {
        productModelId: product.id,
        OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" } }],
      },
      select: {
        id: true,
        position: true,
        quantity: true,
        notes: true,
        productRevisionId: true,
        drawingId: true,
        productRevision: { select: { label: true } },
        part: {
          select: {
            id: true,
            slug: true,
            partNumber: true,
            name: true,
            status: true,
            replacedBy: { select: { id: true, slug: true, partNumber: true, name: true, status: true } },
          },
        },
      },
    }),
    db.drawing.findMany({
      where: {
        productModelId: product.id,
        ...(revision ? { OR: [{ productRevisionId: null }, { productRevisionId: revision.id }] } : publishedRevision),
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        productRevision: { select: { label: true } },
        svgFile: { select: { storageKey: true } },
      },
    }),
    // Servisne informacije: objavljene, za ceo uređaj ili za izabranu (objavljenu) reviziju.
    db.serviceInfoLink.findMany({
      where: {
        productModelId: product.id,
        serviceInfo: PUBLIC_SERVICE_INFO,
        ...(revision ? { OR: [{ productRevisionId: null }, { productRevisionId: revision.id }] } : publishedRevision),
      },
      orderBy: [{ serviceInfo: { issueDate: { sort: "desc", nulls: "last" } } }, { serviceInfo: { publishedAt: "desc" } }],
      select: { serviceInfo: { select: SERVICE_INFO_ITEM_SELECT } },
    }),
    // Ručno kompatibilni delovi (bez arhiviranih).
    db.partCompatibility.findMany({
      where: { productModelId: product.id, part: { status: { not: "ARCHIVED" } } },
      orderBy: { part: { partNumber: "asc" } },
      select: { part: { select: { id: true, slug: true, partNumber: true, name: true, status: true } } },
    }),
  ]);
  // Ista servisna informacija može biti vezana i za uređaj i za reviziju: prikazujemo je jednom.
  const serviceInfos = [...new Map(serviceInfoLinks.map((l) => [l.serviceInfo.id, l.serviceInfo])).values()];

  // Deo koji je već u listi delova ne ponavljamo među kompatibilnim.
  const listedPartIds = new Set(partRows.map((r) => r.part.id));
  const compatibleParts = compatibleRows.map((c) => c.part).filter((p) => !listedPartIds.has(p.id));
  const shopLinks = await shopLinksForParts(user.countryId, [...listedPartIds, ...compatibleParts.map((p) => p.id)]);

  // SVG crteže ubacujemo direktno u stranicu (zbog klikabilnih pozicija).
  const drawings = await Promise.all(
    drawingRows.map(async (d) => ({
      id: d.id,
      title: d.title,
      revisionLabel: revision ? null : (d.productRevision?.label ?? null),
      svg: (await getObjectBytes(d.svgFile.storageKey)).toString("utf8"),
    })),
  );

  // Cover slika uređaja ide prva, pa ostale slike uređaja (bez ponavljanja iste slike).
  const gallery = product.coverFileId
    ? [
        { id: "cover", fileId: product.coverFileId, alt: null },
        ...images.filter((i) => i.fileId !== product.coverFileId),
      ]
    : images;

  // Polja specifikacije: iz kategorija uređaja i svih kategorija iznad njih.
  const chainIds = [...new Set(categoryIds.flatMap((cid) => ancestorChain(categories, cid)))];
  const definitions = applicableDefinitions(
    categoryIds,
    categories,
    await db.attributeDefinition.findMany({ where: { categoryId: { in: chainIds } } }),
  );
  const valueByDefinition = new Map(values.map((v) => [v.attributeDefinitionId, v]));
  // Prikazujemo samo popunjena polja.
  const specs = definitions
    .map((d) => ({ definition: d, text: formatAttributeValue(d, valueByDefinition.get(d.id)) }))
    .filter((s) => s.text !== "—");

  // Putanja: glavna kategorija, ako se vidi korisniku.
  const visible = visibleCategoryIds(categories, categoryIds);
  const primaryId = categoryIds.find((cid) => visible.has(cid));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const base = `/brands/${product.brand.slug}`;
  const chain = primaryId ? ancestorChain(categories, primaryId) : [];
  const slugs = primaryId ? categorySlugPath(categories, primaryId) : [];
  const crumbs = [
    { label: "Home", href: "/" },
    { label: product.brand.name, href: base },
    ...chain.map((cid, i) => ({ label: byId.get(cid)?.name ?? "", href: `${base}/${slugs.slice(0, i + 1).join("/")}` })),
    { label: product.name },
  ];

  const lifecycle = revision?.lifecycleStatus === "DISCONTINUED" ? "DISCONTINUED" : product.lifecycleStatus;
  const details: [string, React.ReactNode][] = [
    ["Brand", product.brand.name],
    ["Model", product.modelDesignation],
    ["Article number", <span key="a" className="font-mono">{product.articleNumber}</span>],
  ];
  if (product.ean) details.push(["EAN", <span key="e" className="font-mono">{product.ean}</span>]);
  if (product.oemDesignation) details.push(["OEM designation", product.oemDesignation]);
  details.push(["Status", LIFECYCLE_LABELS[lifecycle]]);

  return (
    <>
      <Breadcrumbs items={crumbs} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{product.name}</h1>
          <p className="text-muted-foreground">
            {product.brand.name} · {product.modelDesignation}
          </p>
        </div>
        <FavoriteButton productId={product.id} initial={favorite} />
      </div>

      {product.revisions.length > 0 && (
        <nav aria-label="Revisions" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Revision:</span>
          <Link
            href={path}
            replace
            scroll={false}
            aria-current={!revision ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm transition",
              !revision ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary",
            )}
          >
            All revisions
          </Link>
          {product.revisions.map((r) => {
            const years = yearRange(r.yearFrom, r.yearTo);
            const active = r.id === revision?.id;
            return (
              <Link
                key={r.id}
                href={`${path}?rev=${r.id}`}
                replace
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm transition",
                  active ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary",
                )}
              >
                {r.label}
                {years && <span className={cn("ml-1", !active && "text-muted-foreground")}>({years})</span>}
              </Link>
            );
          })}
        </nav>
      )}

      <div className="grid gap-8 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <ImageGallery images={gallery} name={product.name} />
        <div className="grid content-start gap-6 rounded-xl border p-5 shadow-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {product.description && (
            <section className="grid gap-3 border-t pt-5">
              <SectionTitle icon={AlignLeft} color="stone">Description</SectionTitle>
              <p className="text-sm whitespace-pre-line">{product.description}</p>
            </section>
          )}
          <section className="grid gap-3 border-t pt-5">
            <SectionTitle icon={ListChecks} color="violet">Specifications</SectionTitle>
            {specs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No specifications.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {specs.map(({ definition, text }) => (
                    <tr key={definition.id} className="border-b last:border-0">
                      <th scope="row" className="w-2/5 py-2 pr-4 text-left font-normal text-muted-foreground">
                        {definition.label}
                      </th>
                      <td className="py-2">{text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>

      <ProductDocuments
        documents={linksForRevision(documentLinks, revision?.id).flatMap(({ document }) => {
          const [version, ...previous] = document.versions;
          return version ? [{ ...document, version, previous }] : [];
        })}
      />

      {serviceInfos.length > 0 && (
        <section className="grid gap-3">
          <SectionTitle icon={Info} color="blue">Service information</SectionTitle>
          <ServiceInfoList items={serviceInfos} />
        </section>
      )}

      <ProductParts
        key={revision?.id ?? "all"}
        rows={rowsForRevision(partRows, revision?.id ?? null)}
        drawings={drawings}
        shopLinks={shopLinks}
        showRevision={!revision}
      />

      <CompatiblePartsList parts={compatibleParts} shopLinks={shopLinks} />

      {revision?.notes && (
        <section className="grid gap-2">
          <SectionTitle icon={History} color="stone">Revision {revision.label} notes</SectionTitle>
          <p className="max-w-4xl whitespace-pre-line">{revision.notes}</p>
        </section>
      )}
    </>
  );
}
