// Data check after migration: possible duplicates, incomplete data and total record counts.
// The page changes nothing; each item links to the page where it is fixed.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { codeKey, compactKey, duplicateGroups } from "@/lib/catalog/quality";
import { getT, pageMetadata } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";

export const generateMetadata = () => pageMetadata("Data quality", "Admin");

const SHOWN = 200;

type ItemLink = { href: string; label: string };
type Row = { links: ItemLink[]; detail?: string };
type Check = {
  id: string;
  title: string;
  help: string;
  kind: "duplicate" | "missing" | "info";
  rows: Row[];
};
type Group = { title: string; checks: Check[] };

/** Translation languages: "EN, SI" if at least one filled field is missing a translation. */
const TRANSLATIONS = [
  ["En", "EN"],
  ["Sl", "SI"],
] as const;

function missingTranslations(record: Record<string, unknown>, fields: string[]): string | null {
  const missing = TRANSLATIONS.filter(([suffix]) => fields.some((field) => record[field] && !record[`${field}${suffix}`]));
  return missing.length ? missing.map(([, code]) => code).join(", ") : null;
}

export default async function DataQualityPage(props: PageProps<"/[lang]/admin/data-quality">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("Data quality")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Checks after import and migration: possible duplicates, incomplete data and totals. Nothing is changed here; open an item to fix it. Duplicates are only suspicions: check them before deleting anything.")}
        </p>
      </div>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">{t("Checking…")}</p>}
      >
        <Report searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({ searchParams }: { searchParams: PageProps<"/[lang]/admin/data-quality">["searchParams"] }) {
  const t = await getT();
  await requireAdmin();
  // Check opened by a click in the overview (?open=<id>).
  const open = (await searchParams).open;
  const [products, parts, documents, categories, brands, activeShops, totals] =
    await Promise.all([
      db.productModel.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          nameEn: true,
          nameSl: true,
          description: true,
          descriptionEn: true,
          descriptionSl: true,
          articleNumber: true,
          modelDesignation: true,
          ean: true,
          publishStatus: true,
          coverFileId: true,
          brand: { select: { id: true, name: true } },
          categoryLinks: { select: { isPrimary: true } },
          _count: {
            select: { documentLinks: true, parts: true, images: true },
          },
        },
      }),
      db.sparePart.findMany({
        orderBy: { partNumber: "asc" },
        select: {
          id: true,
          partNumber: true,
          name: true,
          nameEn: true,
          nameSl: true,
          description: true,
          descriptionEn: true,
          descriptionSl: true,
          oemPartNumber: true,
          status: true,
          replacedById: true,
          webshopLinks: {
            where: { webshop: { status: "ACTIVE" } },
            select: { webshopId: true },
          },
          _count: { select: { productParts: true } },
        },
      }),
      db.document.findMany({
        orderBy: { title: "asc" },
        select: {
          id: true,
          title: true,
          titleEn: true,
          titleSl: true,
          description: true,
          descriptionEn: true,
          descriptionSl: true,
          publishStatus: true,
          type: { select: { id: true, name: true } },
          versions: { select: { fileId: true } },
          _count: { select: { links: true } },
        },
      }),
      db.category.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          nameEn: true,
          nameSl: true,
          description: true,
          descriptionEn: true,
          descriptionSl: true,
          status: true,
          brand: { select: { name: true } },
          _count: { select: { children: true, productLinks: true } },
        },
      }),
      db.brand.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true, descriptionEn: true, descriptionSl: true },
      }),
      db.webshop.count({ where: { status: "ACTIVE" } }),
      loadTotals(t),
    ]);

  const product = (p: (typeof products)[number]): ItemLink => ({
    href: `/admin/products/${p.id}`,
    label: `${p.name} (${p.articleNumber})`,
  });
  const part = (p: (typeof parts)[number]): ItemLink => ({
    href: `/admin/parts/${p.id}`,
    label: `${p.partNumber} ${p.name}`,
  });
  const document = (d: (typeof documents)[number]): ItemLink => ({
    href: `/admin/documents/${d.id}`,
    label: d.title,
  });
  // Translations: only what users see (published, active).
  const untranslated = <T extends Record<string, unknown>>(items: T[], fields: string[], link: (item: T) => ItemLink): Row[] =>
    items.flatMap((item) => {
      const languages = missingTranslations(item, fields);
      return languages ? [{ links: [link(item)], detail: t("Missing: {languages}", { languages }) }] : [];
    });
  const draft = (status: string) => (status === "DRAFT" ? t("draft") : undefined);

  // Documents that share the same file (the same content is stored once, so they have the same fileId).
  const byFile = new Map<string, Set<(typeof documents)[number]>>();
  for (const d of documents)
    for (const v of d.versions)
      byFile.set(v.fileId, (byFile.get(v.fileId) ?? new Set()).add(d));
  const sameFile = [...byFile.values()]
    .filter((set) => set.size > 1)
    .map((set) => [...set]);

  const groups: Group[] = [
    {
      title: t("Possible duplicates"),
      checks: [
        {
          id: "products-model",
          title: t("Products with the same model designation"),
          help: t("Same brand and the same model designation (ignoring spaces, dashes and letter case)."),
          kind: "duplicate",
          rows: duplicateGroups(
            products,
            (p) => `${p.brand.id}|${compactKey(p.modelDesignation)}`,
          ).map((g) => ({
            links: g.map(product),
            detail: g[0].modelDesignation,
          })),
        },
        {
          id: "products-name",
          title: t("Products with the same name"),
          help: t("Same brand and the same name."),
          kind: "duplicate",
          rows: duplicateGroups(
            products,
            (p) => `${p.brand.id}|${compactKey(p.name)}`,
          ).map((g) => ({ links: g.map(product) })),
        },
        {
          id: "products-ean",
          title: t("Products with the same EAN"),
          help: t("An EAN code should belong to one product only."),
          kind: "duplicate",
          rows: duplicateGroups(products, (p) => p.ean ?? "").map((g) => ({
            links: g.map(product),
            detail: `EAN ${g[0].ean}`,
          })),
        },
        {
          id: "parts-number",
          title: t("Parts with almost the same part number"),
          help: t('Part numbers that differ only in spaces, dashes or leading zeros, e.g. "0012" and "12" (Excel often drops leading zeros).'),
          kind: "duplicate",
          rows: duplicateGroups(parts, (p) => codeKey(p.partNumber)).map(
            (g) => ({ links: g.map(part) }),
          ),
        },
        {
          id: "parts-oem",
          title: t("Parts with the same OEM number"),
          help: t("Different parts with the same factory number may be the same part."),
          kind: "duplicate",
          rows: duplicateGroups(parts, (p) => codeKey(p.oemPartNumber)).map(
            (g) => ({
              links: g.map(part),
              detail: `OEM ${g[0].oemPartNumber}`,
            }),
          ),
        },
        {
          id: "documents-file",
          title: t("Documents with the same file"),
          help: t("The same PDF or Word file was uploaded as more than one document."),
          kind: "duplicate",
          rows: sameFile.map((g) => ({ links: g.map(document) })),
        },
        {
          id: "documents-title",
          title: t("Documents with the same title and type"),
          help: t("Maybe one of them should be a new version of the other."),
          kind: "duplicate",
          rows: duplicateGroups(
            documents,
            (d) => `${d.type.id}|${compactKey(d.title)}`,
          ).map((g) => ({ links: g.map(document), detail: g[0].type.name })),
        },
      ],
    },
    {
      title: t("Products"),
      checks: [
        {
          id: "products-no-category",
          title: t("Without a main category"),
          help: t("Users find products through categories; these cannot be found by browsing."),
          kind: "missing",
          rows: products
            .filter((p) => !p.categoryLinks.some((l) => l.isPrimary))
            .map((p) => ({
              links: [product(p)],
              detail: draft(p.publishStatus),
            })),
        },
        {
          id: "products-no-documents",
          title: t("Without documents"),
          help: t("No manual or other document is linked."),
          kind: "missing",
          rows: products
            .filter((p) => p._count.documentLinks === 0)
            .map((p) => ({
              links: [product(p)],
              detail: draft(p.publishStatus),
            })),
        },
        {
          id: "products-no-parts",
          title: t("Without a spare parts list"),
          help: t("The parts list of the product is empty."),
          kind: "missing",
          rows: products
            .filter((p) => p._count.parts === 0)
            .map((p) => ({
              links: [product(p)],
              detail: draft(p.publishStatus),
            })),
        },
        {
          id: "products-no-image",
          title: t("Without an image"),
          help: t("No cover image and no images in the gallery."),
          kind: "missing",
          rows: products
            .filter((p) => !p.coverFileId && p._count.images === 0)
            .map((p) => ({
              links: [product(p)],
              detail: draft(p.publishStatus),
            })),
        },
        {
          id: "products-draft",
          title: t("Not published yet"),
          help: t("Drafts are not visible to users. Imported products are drafts until you publish them."),
          kind: "info",
          rows: products
            .filter((p) => p.publishStatus === "DRAFT")
            .map((p) => ({ links: [product(p)], detail: p.brand.name })),
        },
      ],
    },
    {
      title: t("Spare parts"),
      checks: [
        {
          id: "parts-unused",
          title: t("Not used in any product"),
          help: t("The part is not in any parts list."),
          kind: "missing",
          rows: parts
            .filter(
              (p) => p._count.productParts === 0 && p.status !== "ARCHIVED",
            )
            .map((p) => ({ links: [part(p)] })),
        },
        {
          id: "parts-discontinued",
          title: t("Discontinued without a replacement"),
          help: t("Users see that the part is discontinued but not what to order instead."),
          kind: "missing",
          rows: parts
            .filter((p) => p.status === "DISCONTINUED" && !p.replacedById)
            .map((p) => ({ links: [part(p)] })),
        },
        {
          id: "parts-webshop",
          title: t("Missing a webshop link"),
          help: t("Not linked on all {count} active webshops, so some users have no Buy button.", { count: activeShops }),
          kind: "missing",
          rows:
            activeShops === 0
              ? []
              : parts
                  .filter(
                    (p) =>
                      p.status !== "ARCHIVED" &&
                      p.webshopLinks.length < activeShops,
                  )
                  .map((p) => ({
                    links: [part(p)],
                    detail: `${p.webshopLinks.length} / ${activeShops}`,
                  })),
        },
      ],
    },
    {
      title: t("Documents and categories"),
      checks: [
        {
          id: "documents-unlinked",
          title: t("Documents not linked to any product"),
          help: t("Users only find documents through products."),
          kind: "missing",
          rows: documents
            .filter((d) => d._count.links === 0)
            .map((d) => ({ links: [document(d)], detail: d.type.name })),
        },
        {
          id: "documents-draft",
          title: t("Documents not published yet"),
          help: t("Documents from bulk upload are drafts until you publish them."),
          kind: "info",
          rows: documents
            .filter((d) => d.publishStatus === "DRAFT")
            .map((d) => ({ links: [document(d)], detail: d.type.name })),
        },
        {
          id: "categories-empty",
          title: t("Empty categories"),
          help: t("No products and no subcategories. Users do not see them."),
          kind: "missing",
          rows: categories
            .filter(
              (c) =>
                c.status === "ACTIVE" &&
                c._count.children === 0 &&
                c._count.productLinks === 0,
            )
            .map((c) => ({
              links: [{ href: `/admin/categories/${c.id}`, label: c.name }],
              detail: c.brand.name,
            })),
        },
      ],
    },
    {
      title: t("Translations"),
      checks: [
        {
          id: "translations-products",
          title: t("Products without a translation"),
          help: t("Published products whose name or description has no English or Slovenian translation. Users in that language see the Serbian text."),
          kind: "missing",
          rows: untranslated(
            products.filter((p) => p.publishStatus === "PUBLISHED"),
            ["name", "description"],
            product,
          ),
        },
        {
          id: "translations-parts",
          title: t("Spare parts without a translation"),
          help: t("Parts whose name or description has no English or Slovenian translation."),
          kind: "missing",
          rows: untranslated(
            parts.filter((p) => p.status !== "ARCHIVED"),
            ["name", "description"],
            part,
          ),
        },
        {
          id: "translations-categories",
          title: t("Categories without a translation"),
          help: t("Active categories whose name or description has no English or Slovenian translation."),
          kind: "missing",
          rows: untranslated(
            categories.filter((c) => c.status === "ACTIVE"),
            ["name", "description"],
            (c) => ({ href: `/admin/categories/${c.id}`, label: `${c.brand.name}: ${c.name}` }),
          ),
        },
        {
          id: "translations-brands",
          title: t("Brands without a translation"),
          help: t("Active brands whose description has no English or Slovenian translation."),
          kind: "missing",
          rows: untranslated(brands, ["description"], (b) => ({ href: `/admin/brands/${b.id}`, label: b.name })),
        },
        {
          id: "translations-documents",
          title: t("Documents without a translation"),
          help: t("Published documents whose title or description has no English or Slovenian translation."),
          kind: "missing",
          rows: untranslated(
            documents.filter((d) => d.publishStatus === "PUBLISHED"),
            ["title", "description"],
            document,
          ),
        },
      ],
    },
  ];

  const checks = groups.flatMap((g) => g.checks);
  return (
    <div className="grid gap-8">
      <Totals totals={totals} />
      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">{t("Summary")}</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {checks.map((check) => (
            <a
              key={check.id}
              href={`?open=${check.id}#${check.id}`}
              className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-accent"
            >
              <span>{check.title}</span>
              <CountBadge check={check} />
            </a>
          ))}
        </div>
      </section>
      {groups.map((group) => (
        <section key={group.title} className="grid gap-3">
          <h2 className="text-lg font-semibold">{group.title}</h2>
          {group.checks.map((check) => (
            <details key={check.id} id={check.id} open={open === check.id} className="rounded-xl border scroll-mt-4">
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="font-medium">{check.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {check.help}
                  </span>
                </span>
                <CountBadge check={check} />
              </summary>
              {check.rows.length > 0 && (
                <ul className="divide-y border-t text-sm">
                  {check.rows.slice(0, SHOWN).map((row, i) => (
                    <li
                      key={i}
                      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2"
                    >
                      {row.links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="hover:underline"
                        >
                          {link.label}
                        </Link>
                      ))}
                      {row.detail && (
                        <span className="text-muted-foreground">
                          {row.detail}
                        </span>
                      )}
                    </li>
                  ))}
                  {check.rows.length > SHOWN && (
                    <li className="px-4 py-2 text-muted-foreground">
                      {t("Showing {shown} of {total}.", { shown: SHOWN, total: check.rows.length })}
                    </li>
                  )}
                </ul>
              )}
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}

function CountBadge({ check }: { check: Check }) {
  const count = check.rows.length;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
        count === 0
          ? "bg-green-600/15 text-green-700"
          : check.kind === "duplicate"
            ? "bg-destructive/15 text-destructive"
            : check.kind === "missing"
              ? "bg-amber-500/15 text-amber-700"
              : "bg-muted text-muted-foreground",
      )}
    >
      {count === 0 ? "OK" : count}
    </span>
  );
}

/** Total record counts: to compare with the old system after migration. */
async function loadTotals(t: Translator) {
  const [
    brands,
    categories,
    productsByStatus,
    revisions,
    parts,
    partRows,
    documentsByStatus,
    documentLinks,
    webshopLinks,
    drawings,
    serviceInfos,
  ] = await Promise.all([
    db.brand.count(),
    db.category.count(),
    db.productModel.groupBy({ by: ["publishStatus"], _count: true }),
    db.productRevision.count(),
    db.sparePart.count(),
    db.productPart.count(),
    db.document.groupBy({ by: ["publishStatus"], _count: true }),
    db.documentLink.count(),
    db.partWebshopLink.count(),
    db.drawing.count(),
    db.serviceInfo.count(),
  ]);
  const byStatus = (rows: { publishStatus: string; _count: number }[]) => {
    const get = (s: string) =>
      rows.find((r) => r.publishStatus === s)?._count ?? 0;
    const total = rows.reduce((sum, r) => sum + r._count, 0);
    return {
      total,
      detail: t("{published} published, {drafts} drafts, {archived} archived", {
        published: get("PUBLISHED"),
        drafts: get("DRAFT"),
        archived: get("ARCHIVED"),
      }),
    };
  };
  const products = byStatus(productsByStatus);
  const documents = byStatus(documentsByStatus);
  return [
    { label: t("Brands"), value: brands },
    { label: t("Categories"), value: categories },
    { label: t("Products"), value: products.total, detail: products.detail },
    { label: t("Revisions"), value: revisions },
    { label: t("Spare parts"), value: parts },
    { label: t("Parts list rows"), value: partRows },
    { label: t("Documents"), value: documents.total, detail: documents.detail },
    { label: t("Document links to products"), value: documentLinks },
    { label: t("Webshop codes"), value: webshopLinks },
    { label: t("Drawings"), value: drawings },
    { label: t("Service information"), value: serviceInfos },
  ];
}

async function Totals({
  totals,
}: {
  totals: { label: string; value: number; detail?: string }[];
}) {
  const t = await getT();
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t("Totals")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Compare these numbers with the old system to check that everything was migrated.")}
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {totals.map((item) => (
          <div key={item.label} className="rounded-lg border px-3 py-2">
            <div className="text-sm text-muted-foreground">{item.label}</div>
            <div className="text-2xl font-semibold">{item.value}</div>
            {item.detail && (
              <div className="text-xs text-muted-foreground">{item.detail}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
