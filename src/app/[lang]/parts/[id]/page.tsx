// Stranica rezervnog dela za korisnike: podaci, slika, link ka webshopu, zamenski deo i uređaji u kojima se koristi.
// Link je čitljiv (/parts/<šifra>-<naziv>); stari linkovi preusmeravaju na trenutni.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { FramedImage } from "@/components/framed-image";
import { PartStatusBadge } from "@/components/admin/part-status-badge";
import { requireUser } from "@/lib/auth/dal";
import { canSeeInternal } from "@/lib/auth/roles";
import { contentDb as db } from "@/lib/db";
import { comparePositions } from "@/lib/parts/parts";
import { shopLinksForParts } from "@/lib/webshops/queries";
import { BuyLinks } from "@/components/catalog/buy-links";
import { findPartByLink, redirectToCurrentLink } from "@/lib/catalog/link-lookup";
import { partPath, productPath } from "@/lib/catalog/links";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Spare part");

type Props = PageProps<"/[lang]/parts/[id]">;

export default async function PartPage(props: Props) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Part params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const visiblePart = { status: { not: "ARCHIVED" } } as const;

/** Koliko kompatibilnih uređaja se vidi odmah uz šifru dela. */
const COMPATIBLE_SHOWN = 6;

async function Part({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [user, t] = await Promise.all([requireUser(), getT()]);
  const [{ id: param }, query] = await Promise.all([params, searchParams]);
  const found = await findPartByLink(param);
  if (!found) notFound();
  const part = await db.sparePart.findFirst({
    where: { id: found.id, ...visiblePart },
    include: {
      replacedBy: { where: visiblePart, select: { id: true, slug: true, partNumber: true, name: true } },
      replaces: { where: visiblePart, select: { id: true, slug: true, partNumber: true, name: true }, orderBy: { partNumber: "asc" } },
      // Ručno kompatibilni uređaji: isto samo objavljeni uređaji aktivnih brendova.
      compatibleProducts: {
        where: { productModel: { publishStatus: "PUBLISHED", brand: { status: "ACTIVE" } } },
        select: {
          productModel: {
            select: { id: true, slug: true, name: true, modelDesignation: true, brand: { select: { name: true, slug: true } } },
          },
        },
      },
      // Gde se koristi: samo objavljeni uređaji aktivnih brendova.
      productParts: {
        where: {
          productModel: { publishStatus: "PUBLISHED", brand: { status: "ACTIVE" } },
          OR: [{ productRevisionId: null }, { productRevision: { publishStatus: "PUBLISHED" } }],
        },
        select: {
          id: true,
          position: true,
          quantity: true,
          productRevision: { select: { id: true, label: true } },
          productModel: {
            select: { id: true, slug: true, name: true, modelDesignation: true, brand: { select: { name: true, slug: true } } },
          },
        },
      },
    },
  });
  if (!part) notFound();
  redirectToCurrentLink("/parts", param, part, query);
  const shopLinks = (await shopLinksForParts(user.countryId, [part.id]))[part.id] ?? [];

  const uses = [...part.productParts].sort(
    (a, b) =>
      a.productModel.name.localeCompare(b.productModel.name) || comparePositions(a.position ?? "", b.position ?? ""),
  );

  // Uređaji kojima deo odgovara, a nije u njihovoj listi delova (bez pozicije i količine).
  const usedIn = new Set(uses.map((u) => u.productModel.id));
  const alsoFits = part.compatibleProducts
    .map((c) => c.productModel)
    .filter((p) => !usedIn.has(p.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Svi uređaji kojima deo odgovara (iz liste delova i ručno dodati), jednom po uređaju; prvih nekoliko
  // se vidi odmah uz šifru, a ceo spisak je u tabeli ispod.
  const fitsDevices = [...new Map([...uses.map((u) => u.productModel), ...alsoFits].map((p) => [p.id, p])).values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const shownDevices = fitsDevices.slice(0, COMPATIBLE_SHOWN);

  const details: [string, React.ReactNode][] = [[t("Part number"), <span key="p" className="font-mono">{part.partNumber}</span>]];
  if (part.oemPartNumber && canSeeInternal(user.role)) details.push([t("OEM part number"), <span key="o" className="font-mono">{part.oemPartNumber}</span>]);
  if (part.oemManufacturer && canSeeInternal(user.role)) details.push([t("OEM manufacturer"), part.oemManufacturer]);
  if (fitsDevices.length > 0) {
    details.push([
      t("Compatible with"),
      <span key="c" className="font-medium">
        {shownDevices.map((product, index) => (
          <span key={product.id}>
            {index > 0 && ", "}
            <Link href={productPath(product)} className="hover:underline">
              {product.name}
            </Link>
          </span>
        ))}
        {fitsDevices.length > shownDevices.length && (
          <>
            {" "}
            <a href="#fits" className="font-normal text-muted-foreground hover:underline">
              {t("and {count} more", { count: fitsDevices.length - shownDevices.length })}
            </a>
          </>
        )}
      </span>,
    ]);
  }
  details.push([t("Status"), <PartStatusBadge key="s" status={part.status} />]);

  return (
    <>
      <Breadcrumbs items={[{ label: t("Home"), href: "/" }, { label: t("Spare parts"), href: "/parts" }, { label: part.partNumber }]} />
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{part.name}</h1>
        <p className="font-mono text-muted-foreground">{part.partNumber}</p>
      </div>

      {part.replacedBy && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <strong>{t("This part was replaced by")}</strong>
          <Link href={partPath(part.replacedBy)} className="font-mono font-medium hover:underline">
            {part.replacedBy.partNumber}
          </Link>
          <span>{part.replacedBy.name}</span>
          {part.supersessionNote && <span className="w-full text-muted-foreground">{part.supersessionNote}</span>}
        </p>
      )}

      <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {part.imageFileId ? (
          <FramedImage fileId={part.imageFileId} alt={part.name} className="rounded-xl border" sizes="480px" />
        ) : (
          <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted/30 text-sm text-muted-foreground">
            {t("No image")}
          </div>
        )}
        <div className="grid content-start gap-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <BuyLinks links={shopLinks} />
          {part.description && <p className="whitespace-pre-line">{part.description}</p>}
          {part.replaces.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {t("Replaces:")}{" "}
              {part.replaces.map((old, index) => (
                <span key={old.id}>
                  {index > 0 && ", "}
                  <Link href={partPath(old)} className="font-mono hover:underline">
                    {old.partNumber}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      </div>

      <section id="fits" className="grid scroll-mt-20 gap-3">
        <h2 className="text-lg font-semibold">{t("Fits these devices")}</h2>
        {uses.length === 0 && alsoFits.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("No published devices use this part yet.")}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">{t("Device")}</th>
                  <th className="px-4 py-2 font-medium">{t("Revision")}</th>
                  <th className="px-4 py-2 font-medium">{t("Pos.")}</th>
                  <th className="px-4 py-2 font-medium">{t("Qty")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {uses.map((use) => {
                  const product = use.productModel;
                  const href = use.productRevision
                    ? `${productPath(product)}?rev=${use.productRevision.id}`
                    : productPath(product);
                  return (
                    <tr key={use.id}>
                      <td className="px-4 py-2">
                        <Link href={href} className="font-medium hover:underline">
                          {product.name}
                        </Link>
                        <div className="text-muted-foreground">
                          {product.brand.name} · {product.modelDesignation}
                        </div>
                      </td>
                      <td className="px-4 py-2">{use.productRevision?.label ?? t("All")}</td>
                      <td className="px-4 py-2">{use.position ?? "—"}</td>
                      <td className="px-4 py-2">{use.quantity}</td>
                    </tr>
                  );
                })}
                {alsoFits.map((product) => (
                  <tr key={`fits-${product.id}`}>
                    <td className="px-4 py-2">
                      <Link href={productPath(product)} className="font-medium hover:underline">
                        {product.name}
                      </Link>
                      <div className="text-muted-foreground">
                        {product.brand.name} · {product.modelDesignation}
                      </div>
                    </td>
                    <td className="px-4 py-2">{t("All")}</td>
                    <td className="px-4 py-2 text-muted-foreground" colSpan={2}>
                      {t("Compatible, not on the drawing")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
