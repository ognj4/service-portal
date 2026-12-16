// Stranica rezervnog dela u admin panelu: podaci odmah na vrhu, a slika, gde se deo koristi i brisanje
// u uskoj koloni desno. Linkovi ka webshopovima su u sklopivoj sekciji ispod forme.
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { comparePositions } from "@/lib/parts/parts";
import { requireAdmin } from "@/lib/auth/dal";
import { deletePart, savePart, searchProductsForParts } from "../actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { PartForm } from "@/components/admin/part-form";
import { PartStatusBadge } from "@/components/admin/part-status-badge";
import { SingleImageField } from "@/components/admin/single-image-field";
import { PartWebshopLinks } from "@/components/admin/part-webshop-links";
import { Collapsible, EditLayout, Panel } from "@/components/admin/form-layout";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Part", "Admin");

type Props = PageProps<"/[lang]/admin/parts/[id]">;

export default async function PartPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/parts" className="text-sm text-muted-foreground hover:underline">
        {t("← All parts")}
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Part params={props.params} />
      </Suspense>
    </div>
  );
}

async function Part({ params }: { params: Props["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id } = await params;
  const part = await db.sparePart.findUnique({
    where: { id },
    include: {
      replacedBy: { select: { id: true, partNumber: true, name: true } },
      replaces: { select: { id: true, partNumber: true, name: true }, orderBy: { partNumber: "asc" } },
      compatibleProducts: {
        select: {
          productModel: {
            select: { id: true, name: true, articleNumber: true, modelDesignation: true, brand: { select: { name: true } } },
          },
        },
        orderBy: { productModel: { name: "asc" } },
      },
      productParts: {
        select: {
          id: true,
          position: true,
          quantity: true,
          productRevision: { select: { label: true } },
          productModel: { select: { id: true, name: true, articleNumber: true } },
        },
      },
    },
  });
  if (!part) notFound();
  const [webshops, links] = await Promise.all([
    db.webshop.findMany({
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, urlTemplate: true, status: true, countries: { select: { code: true }, orderBy: { code: "asc" } } },
    }),
    db.partWebshopLink.findMany({ where: { partId: part.id }, select: { webshopId: true, articleCode: true, url: true, externalId: true } }),
  ]);
  const linkByShop = new Map(links.map((l) => [l.webshopId, l]));
  const linkedCount = webshops.filter((w) => linkByShop.has(w.id)).length;

  const uses = [...part.productParts].sort(
    (a, b) =>
      a.productModel.name.localeCompare(b.productModel.name) ||
      comparePositions(a.position ?? "", b.position ?? ""),
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          <span className="font-mono">{part.partNumber}</span> · {part.name}
        </h1>
        <PartStatusBadge status={part.status} />
      </div>
      {part.replacedBy && (
        <p className="text-sm">
          {t("Replaced by")}{" "}
          <Link href={`/admin/parts/${part.replacedBy.id}`} className="font-mono font-medium hover:underline">
            {part.replacedBy.partNumber}
          </Link>{" "}
          {part.replacedBy.name}
        </p>
      )}
      {part.replaces.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("Replaces:")}{" "}
          {part.replaces.map((old, index) => (
            <span key={old.id}>
              {index > 0 && ", "}
              <Link href={`/admin/parts/${old.id}`} className="font-mono hover:underline">
                {old.partNumber}
              </Link>
            </span>
          ))}
        </p>
      )}

      <EditLayout
        aside={
          <>
            <SingleImageField owner={{ kind: "SparePart", id: part.id }} fileId={part.imageFileId} title={t("Image")} ratio="product" />
            <Panel title={t("Where used ({count})", { count: uses.length })}>
              {uses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("Not used in any product yet. Add it on a product page, in the Spare parts tab.")}
                </p>
              ) : (
                <ul className="-my-2 max-h-96 divide-y overflow-y-auto text-sm">
                  {uses.map((use) => (
                    <li key={use.id} className="py-2">
                      <Link href={`/admin/products/${use.productModel.id}?tab=parts`} className="font-medium hover:underline">
                        {use.productModel.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono">{use.productModel.articleNumber}</span>
                        {" · "}
                        {use.productRevision?.label ?? t("All revisions")} · {t("pos.")} {use.position ?? "—"} · {t("qty")} {use.quantity}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel
              title={t("Delete part")}
              description={t("Only possible when the part is not used in any product. Otherwise set its status to Archived.")}
            >
              <DeleteButton
                action={deletePart.bind(null, part.id)}
                confirmText={t("Delete {name} permanently? This cannot be undone.", { name: part.partNumber })}
              />
            </Panel>
          </>
        }
      >
        <PartForm
          action={savePart}
          initial={{
            ...part,
            replacementPartNumber: part.replacedBy?.partNumber ?? "",
            compatibleProducts: part.compatibleProducts.map(({ productModel: p }) => ({ ...p, brand: p.brand.name })),
          }}
          cancelHref="/admin/parts"
          searchProducts={searchProductsForParts}
        />

        <Collapsible
          title={t("Webshop links")}
          summary={webshops.length === 0 ? t("No webshops") : t("{linked} of {total} linked", { linked: linkedCount, total: webshops.length })}
        >
          {webshops.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("No webshops yet. Add them under")}{" "}
              <Link href="/admin/webshops" className="underline">{t("Webshops")}</Link>.
            </p>
          ) : (
            <PartWebshopLinks
              partId={part.id}
              partNumber={part.partNumber}
              rows={webshops.map((w) => ({
                webshop: { ...w, countries: w.countries.map((c) => c.code).join(", ") },
                link: linkByShop.get(w.id) ?? null,
              }))}
            />
          )}
        </Collapsible>
      </EditLayout>
    </>
  );
}
