// Provera podataka posle migracije: mogući duplikati, nepotpuni podaci i ukupan broj zapisa.
// Stranica ništa ne menja; svaka stavka vodi na stranicu gde se ispravlja.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { codeKey, compactKey, duplicateGroups } from "@/lib/catalog/quality";

export const metadata: Metadata = {
  title: "Data quality · Admin · Service Portal",
};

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

export default function DataQualityPage(props: PageProps<"/admin/data-quality">) {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Data quality</h1>
        <p className="text-sm text-muted-foreground">
          Checks after import and migration: possible duplicates, incomplete
          data and totals. Nothing is changed here; open an item to fix it.
          Duplicates are only suspicions: check them before deleting anything.
        </p>
      </div>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Checking…</p>}
      >
        <Report searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({ searchParams }: { searchParams: PageProps<"/admin/data-quality">["searchParams"] }) {
  await requireAdmin();
  // Provera otvorena klikom u pregledu (?open=<id>).
  const open = (await searchParams).open;
  const [products, parts, documents, categories, activeShops, totals] =
    await Promise.all([
      db.productModel.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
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
          status: true,
          brand: { select: { name: true } },
          _count: { select: { children: true, productLinks: true } },
        },
      }),
      db.webshop.count({ where: { status: "ACTIVE" } }),
      loadTotals(),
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
  const draft = (status: string) => (status === "DRAFT" ? "draft" : undefined);

  // Dokumenti koji dele isti fajl (isti sadržaj se čuva samo jednom, pa imaju isti fileId).
  const byFile = new Map<string, Set<(typeof documents)[number]>>();
  for (const d of documents)
    for (const v of d.versions)
      byFile.set(v.fileId, (byFile.get(v.fileId) ?? new Set()).add(d));
  const sameFile = [...byFile.values()]
    .filter((set) => set.size > 1)
    .map((set) => [...set]);

  const groups: Group[] = [
    {
      title: "Possible duplicates",
      checks: [
        {
          id: "products-model",
          title: "Products with the same model designation",
          help: "Same brand and the same model designation (ignoring spaces, dashes and letter case).",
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
          title: "Products with the same name",
          help: "Same brand and the same name.",
          kind: "duplicate",
          rows: duplicateGroups(
            products,
            (p) => `${p.brand.id}|${compactKey(p.name)}`,
          ).map((g) => ({ links: g.map(product) })),
        },
        {
          id: "products-ean",
          title: "Products with the same EAN",
          help: "An EAN code should belong to one product only.",
          kind: "duplicate",
          rows: duplicateGroups(products, (p) => p.ean ?? "").map((g) => ({
            links: g.map(product),
            detail: `EAN ${g[0].ean}`,
          })),
        },
        {
          id: "parts-number",
          title: "Parts with almost the same part number",
          help: 'Part numbers that differ only in spaces, dashes or leading zeros, e.g. "0012" and "12" (Excel often drops leading zeros).',
          kind: "duplicate",
          rows: duplicateGroups(parts, (p) => codeKey(p.partNumber)).map(
            (g) => ({ links: g.map(part) }),
          ),
        },
        {
          id: "parts-oem",
          title: "Parts with the same OEM number",
          help: "Different parts with the same factory number may be the same part.",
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
          title: "Documents with the same file",
          help: "The same PDF or Word file was uploaded as more than one document.",
          kind: "duplicate",
          rows: sameFile.map((g) => ({ links: g.map(document) })),
        },
        {
          id: "documents-title",
          title: "Documents with the same title and type",
          help: "Maybe one of them should be a new version of the other.",
          kind: "duplicate",
          rows: duplicateGroups(
            documents,
            (d) => `${d.type.id}|${compactKey(d.title)}`,
          ).map((g) => ({ links: g.map(document), detail: g[0].type.name })),
        },
      ],
    },
    {
      title: "Products",
      checks: [
        {
          id: "products-no-category",
          title: "Without a main category",
          help: "Users find products through categories; these cannot be found by browsing.",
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
          title: "Without documents",
          help: "No manual or other document is linked.",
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
          title: "Without a spare parts list",
          help: "The parts list of the product is empty.",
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
          title: "Without an image",
          help: "No cover image and no images in the gallery.",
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
          title: "Not published yet",
          help: "Drafts are not visible to users. Imported products are drafts until you publish them.",
          kind: "info",
          rows: products
            .filter((p) => p.publishStatus === "DRAFT")
            .map((p) => ({ links: [product(p)], detail: p.brand.name })),
        },
      ],
    },
    {
      title: "Spare parts",
      checks: [
        {
          id: "parts-unused",
          title: "Not used in any product",
          help: "The part is not in any parts list.",
          kind: "missing",
          rows: parts
            .filter(
              (p) => p._count.productParts === 0 && p.status !== "ARCHIVED",
            )
            .map((p) => ({ links: [part(p)] })),
        },
        {
          id: "parts-discontinued",
          title: "Discontinued without a replacement",
          help: "Users see that the part is discontinued but not what to order instead.",
          kind: "missing",
          rows: parts
            .filter((p) => p.status === "DISCONTINUED" && !p.replacedById)
            .map((p) => ({ links: [part(p)] })),
        },
        {
          id: "parts-webshop",
          title: "Missing a webshop link",
          help: `Not linked on all ${activeShops} active webshops, so some users have no Buy button.`,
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
      title: "Documents and categories",
      checks: [
        {
          id: "documents-unlinked",
          title: "Documents not linked to any product",
          help: "Users only find documents through products.",
          kind: "missing",
          rows: documents
            .filter((d) => d._count.links === 0)
            .map((d) => ({ links: [document(d)], detail: d.type.name })),
        },
        {
          id: "documents-draft",
          title: "Documents not published yet",
          help: "Documents from bulk upload are drafts until you publish them.",
          kind: "info",
          rows: documents
            .filter((d) => d.publishStatus === "DRAFT")
            .map((d) => ({ links: [document(d)], detail: d.type.name })),
        },
        {
          id: "categories-empty",
          title: "Empty categories",
          help: "No products and no subcategories. Users do not see them.",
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
  ];

  const checks = groups.flatMap((g) => g.checks);
  return (
    <div className="grid gap-8">
      <Totals totals={totals} />
      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Summary</h2>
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
                      Showing {SHOWN} of {check.rows.length}.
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

/** Ukupan broj zapisa: za poređenje sa starim sistemom posle migracije. */
async function loadTotals() {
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
      detail: `${get("PUBLISHED")} published, ${get("DRAFT")} drafts, ${get("ARCHIVED")} archived`,
    };
  };
  const products = byStatus(productsByStatus);
  const documents = byStatus(documentsByStatus);
  return [
    { label: "Brands", value: brands },
    { label: "Categories", value: categories },
    { label: "Products", value: products.total, detail: products.detail },
    { label: "Revisions", value: revisions },
    { label: "Spare parts", value: parts },
    { label: "Parts list rows", value: partRows },
    { label: "Documents", value: documents.total, detail: documents.detail },
    { label: "Document links to products", value: documentLinks },
    { label: "Webshop codes", value: webshopLinks },
    { label: "Drawings", value: drawings },
    { label: "Service information", value: serviceInfos },
  ];
}

function Totals({
  totals,
}: {
  totals: { label: string; value: number; detail?: string }[];
}) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="text-lg font-semibold">Totals</h2>
        <p className="text-sm text-muted-foreground">
          Compare these numbers with the old system to check that everything was
          migrated.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {totals.map((t) => (
          <div key={t.label} className="rounded-lg border px-3 py-2">
            <div className="text-sm text-muted-foreground">{t.label}</div>
            <div className="text-2xl font-semibold">{t.value}</div>
            {t.detail && (
              <div className="text-xs text-muted-foreground">{t.detail}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
