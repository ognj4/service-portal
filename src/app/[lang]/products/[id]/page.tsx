// Stranica uređaja za korisnike: gore slike, osnovni podaci, specifikacije i glavna dugmad,
// a ispod traka sa odeljcima (dokumenti, servisne informacije, crteži i delovi, kompatibilni delovi).
// Revizija je samo oznaka: izborom revizije (?rev=...) filtriraju se delovi, crteži i dokumenti.
// Link je čitljiv (/products/<brend>-<šifra>-<naziv>); stari linkovi preusmeravaju na trenutni.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Download, Info, MessageSquareWarning, Wrench } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ImageGallery } from "@/components/catalog/image-gallery";
import { SectionTitle } from "@/components/catalog/section-title";
import { DetailHero } from "@/components/catalog/detail-hero";
import { InfoGrid, type InfoItem } from "@/components/catalog/info-grid";
import { SpecList } from "@/components/catalog/spec-list";
import { StatusPill } from "@/components/catalog/status-pill";
import { ExpandableText } from "@/components/catalog/expandable-text";
import { SectionNav, type SectionNavItem } from "@/components/catalog/section-nav";
import { Button } from "@/components/ui/button";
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
import { countryLanguage, fileMeta, pickMainDocument } from "@/lib/documents/main-document";
import { rowsForRevision } from "@/lib/parts/parts";
import { serviceInfoVisibleTo } from "@/lib/service-info/service-info";
import { canSeeInternal, visibleVisibilities } from "@/lib/auth/roles";
import { contentDb } from "@/lib/db";
import { getObjectBytes } from "@/lib/storage/storage";
import { cn } from "@/lib/utils";
import { getT, pageMetadata } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/config";

export const generateMetadata = () => pageMetadata("Device");

type Props = PageProps<"/[lang]/products/[id]">;

export default async function ProductPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 py-8">
        <main className="grid min-w-0 flex-1 content-start gap-6">
          <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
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
  const [user, t] = await Promise.all([requireUser(), getT()]);
  const [{ id: param }, query] = await Promise.all([params, searchParams]);
  const { rev } = query;
  const found = await findProductByLink(param);
  if (!found) notFound();

  const product = await contentDb.productModel.findFirst({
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
  const [categories, images, values, documentLinks, partRows, drawingRows, serviceInfoLinks, compatibleRows, country] = await Promise.all([
    contentDb.category.findMany({
      where: { brandId: product.brandId },
      select: { id: true, parentId: true, slug: true, name: true, sortOrder: true, status: true },
    }),
    contentDb.productImage.findMany({
      where: { productModelId: product.id },
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
      select: { id: true, fileId: true, alt: true },
    }),
    contentDb.attributeValue.findMany({
      where: { productModelId: product.id },
      select: { attributeDefinitionId: true, valueText: true, valueNumber: true, valueBoolean: true },
    }),
    // Dokumenti: samo objavljeni, sa svim verzijama (prva je trenutna).
    contentDb.documentLink.findMany({
      where: {
        productModelId: product.id,
        document: { publishStatus: "PUBLISHED", visibility: { in: visibleVisibilities(user.role) } },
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
    contentDb.productPart.findMany({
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
    contentDb.drawing.findMany({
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
    contentDb.serviceInfoLink.findMany({
      where: {
        productModelId: product.id,
        serviceInfo: serviceInfoVisibleTo(user.role),
        ...(revision ? { OR: [{ productRevisionId: null }, { productRevisionId: revision.id }] } : publishedRevision),
      },
      orderBy: [{ serviceInfo: { issueDate: { sort: "desc", nulls: "last" } } }, { serviceInfo: { publishedAt: "desc" } }],
      select: { serviceInfo: { select: SERVICE_INFO_ITEM_SELECT } },
    }),
    // Ručno kompatibilni delovi (bez arhiviranih).
    contentDb.partCompatibility.findMany({
      where: { productModelId: product.id, part: { status: { not: "ARCHIVED" } } },
      orderBy: { part: { partNumber: "asc" } },
      select: { part: { select: { id: true, slug: true, partNumber: true, name: true, status: true } } },
    }),
    // Zemlja korisnika: za izbor jezika glavnog dokumenta.
    contentDb.country.findUnique({ where: { id: user.countryId }, select: { code: true } }),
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
    await contentDb.attributeDefinition.findMany({ where: { categoryId: { in: chainIds } } }),
  );
  const valueByDefinition = new Map(values.map((v) => [v.attributeDefinitionId, v]));
  // Prikazujemo samo popunjena polja.
  const specs = definitions
    .map((d) => ({ id: d.id, label: d.label, value: formatAttributeValue(d, valueByDefinition.get(d.id), { yes: t("Yes"), no: t("No") }) }))
    .filter((s) => s.value !== "—");

  // Putanja: glavna kategorija, ako se vidi korisniku.
  const visible = visibleCategoryIds(categories, categoryIds);
  const primaryId = categoryIds.find((cid) => visible.has(cid));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const base = `/brands/${product.brand.slug}`;
  const chain = primaryId ? ancestorChain(categories, primaryId) : [];
  const slugs = primaryId ? categorySlugPath(categories, primaryId) : [];
  const crumbs = [
    { label: t("Home"), href: "/" },
    { label: product.brand.name, href: base },
    ...chain.map((cid, i) => ({ label: byId.get(cid)?.name ?? "", href: `${base}/${slugs.slice(0, i + 1).join("/")}` })),
    { label: product.name },
  ];

  const lifecycle = revision?.lifecycleStatus === "DISCONTINUED" ? "DISCONTINUED" : product.lifecycleStatus;
  const details: InfoItem[] = [
    { label: t("Brand"), value: product.brand.name },
    { label: t("Model"), value: product.modelDesignation },
    { label: t("Article number"), value: product.articleNumber, mono: true },
  ];
  if (product.ean) details.push({ label: "EAN", value: product.ean, mono: true });
  if (product.oemDesignation && canSeeInternal(user.role)) details.push({ label: t("OEM designation"), value: product.oemDesignation });

  const documents = linksForRevision(documentLinks, revision?.id).flatMap(({ document }) => {
    const [version, ...previous] = document.versions;
    return version ? [{ ...document, version, previous }] : [];
  });
  const preferredLanguage = documentLanguage(t.locale, country?.code);
  const mainDocument = pickMainDocument(documents, preferredLanguage);
  const parts = rowsForRevision(partRows, revision?.id ?? null);
  const hasParts = parts.length > 0 || drawings.length > 0;

  // Traka sa odeljcima: samo odeljci koji postoje na stranici.
  const sections: SectionNavItem[] = [{ id: "documents", label: t("Documents"), count: documents.length }];
  if (serviceInfos.length > 0) sections.push({ id: "service-info", label: t("Service info"), count: serviceInfos.length });
  if (hasParts) {
    sections.push({
      id: "parts",
      label: drawings.length > 0 ? t("Exploded view & parts") : t("Spare parts"),
      count: parts.length,
    });
  }
  if (compatibleParts.length > 0) {
    sections.push({ id: "compatible-parts", label: t("Compatible parts"), count: compatibleParts.length });
  }

  const primaryCategory = primaryId ? byId.get(primaryId)?.name : null;

  return (
    <>
      <Breadcrumbs items={crumbs} />

      <DetailHero
        media={<ImageGallery images={gallery} name={product.name} />}
        eyebrow={
          <>
            {primaryCategory && <span>{primaryCategory}</span>}
            <StatusPill active={lifecycle === "ACTIVE"}>{t(LIFECYCLE_LABELS[lifecycle])}</StatusPill>
          </>
        }
        title={product.name}
        subtitle={`${product.brand.name} · ${product.modelDesignation}`}
      >
        <InfoGrid items={details} />
        <SpecList items={specs} />
        {product.description && <ExpandableText>{product.description}</ExpandableText>}

        {product.revisions.length > 0 && (
          <div className="grid gap-2">
            <nav aria-label={t("Revisions")} className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm text-muted-foreground">{t("Revision:")}</span>
              <RevisionChip href={path} active={!revision}>
                {t("All")}
              </RevisionChip>
              {product.revisions.map((r) => {
                const years = t.raw(yearRange(r.yearFrom, r.yearTo));
                const active = r.id === revision?.id;
                return (
                  <RevisionChip key={r.id} href={`${path}?rev=${r.id}`} active={active}>
                    {r.label}
                    {years && <span className={cn("ml-1", !active && "text-muted-foreground")}>({years})</span>}
                  </RevisionChip>
                );
              })}
            </nav>
            {revision?.notes && (
              <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm whitespace-pre-line text-muted-foreground">
                <span className="font-medium text-foreground">{t("Revision {label}:", { label: revision.label })}</span> {revision.notes}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {mainDocument && (
            <Button asChild>
              <a href={`/api/files/${mainDocument.version.file.id}?download`} title={mainDocument.title}>
                <Download /> {mainDocument.type.name}
                <span className="text-xs font-normal opacity-80">{fileMeta(mainDocument.version.file)}</span>
              </a>
            </Button>
          )}
          {hasParts && (
            <Button variant="outline" asChild>
              <a href="#parts">
                <Wrench /> {t("Spare parts")}
                <span className="text-xs font-normal text-muted-foreground">{parts.length}</span>
              </a>
            </Button>
          )}
          <FavoriteButton productId={product.id} initial={favorite} size="default" />
          <Button variant="ghost" asChild>
            <Link href={`/feedback?from=${encodeURIComponent(path)}`} prefetch={false}>
              <MessageSquareWarning /> {t("Report a problem")}
            </Link>
          </Button>
        </div>
      </DetailHero>

      <SectionNav items={sections} />

      <ProductDocuments id="documents" documents={documents} language={preferredLanguage} />

      {serviceInfos.length > 0 && (
        <section id="service-info" className="grid scroll-mt-20 gap-3">
          <SectionTitle icon={Info} count={serviceInfos.length}>
            {t("Service information")}
          </SectionTitle>
          <ServiceInfoList items={serviceInfos} />
        </section>
      )}

      <ProductParts
        key={revision?.id ?? "all"}
        id="parts"
        rows={parts}
        drawings={drawings}
        shopLinks={shopLinks}
        showRevision={!revision}
      />

      <CompatiblePartsList id="compatible-parts" parts={compatibleParts} shopLinks={shopLinks} />
    </>
  );
}

function RevisionChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-3 py-1 text-sm transition",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary",
      )}
    >
      {children}
    </Link>
  );
}

/**
 * Jezik glavnog dokumenta: jezik sajta (EN/SI), a na srpskom sajtu jezik zemlje korisnika
 * (npr. hrvatski za HR), pa srpski.
 */
function documentLanguage(locale: Locale, countryCode: string | null | undefined): string {
  if (locale !== "sr") return locale;
  return countryLanguage(countryCode) ?? "sr";
}
