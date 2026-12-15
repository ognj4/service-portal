// Stranica rezervnog dela u admin panelu: podaci, slika, zamene, gde se deo koristi i linkovi ka webshopovima.
import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Part · Admin · Service Portal" };

type Props = PageProps<"/admin/parts/[id]">;

export default function PartPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/parts" className="text-sm text-muted-foreground hover:underline">
        ← All parts
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Part params={props.params} />
      </Suspense>
    </div>
  );
}

async function Part({ params }: { params: Props["params"] }) {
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
          Replaced by{" "}
          <Link href={`/admin/parts/${part.replacedBy.id}`} className="font-mono font-medium hover:underline">
            {part.replacedBy.partNumber}
          </Link>{" "}
          {part.replacedBy.name}
        </p>
      )}
      {part.replaces.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Replaces:{" "}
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

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Where used</h2>
        {uses.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
            Not used in any product yet. Add it on a product page, in the Spare parts tab.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Revision</th>
                  <th className="px-4 py-3 font-medium">Pos.</th>
                  <th className="px-4 py-3 font-medium">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {uses.map((use) => (
                  <tr key={use.id}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/products/${use.productModel.id}?tab=parts`} className="font-medium hover:underline">
                        {use.productModel.name}
                      </Link>
                      <div className="font-mono text-xs text-muted-foreground">{use.productModel.articleNumber}</div>
                    </td>
                    <td className="px-4 py-3">{use.productRevision?.label ?? "All"}</td>
                    <td className="px-4 py-3">{use.position ?? "—"}</td>
                    <td className="px-4 py-3">{use.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Webshop links</h2>
        {webshops.length === 0 ? (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
            No webshops yet. Add them under <Link href="/admin/webshops" className="underline">Webshops</Link>.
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
      </section>

      <section className="grid gap-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Details</h2>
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
      </section>

      <SingleImageField owner={{ kind: "SparePart", id: part.id }} fileId={part.imageFileId} title="Image" ratio="product" />

      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete part</h2>
        <p className="text-sm text-muted-foreground">
          Only possible when the part is not used in any product. Otherwise set its status to Archived.
        </p>
        <DeleteButton
          action={deletePart.bind(null, part.id)}
          confirmText={`Delete ${part.partNumber} permanently? This cannot be undone.`}
        />
      </section>
    </>
  );
}
