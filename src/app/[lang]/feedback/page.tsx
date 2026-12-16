// Utisci i predlozi: prijava problema za uređaj (podrazumevano) ili predlog za unapređenje.
// Kad korisnik dolazi sa stranice uređaja (?from=/products/...), uređaj je već izabran.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { findProductByLink } from "@/lib/catalog/link-lookup";
import { parseFeedbackKind, productLinkFromPath, safePagePath } from "@/lib/feedback/validation";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Feedback");

export default async function FeedbackPage({ searchParams }: PageProps<"/[lang]/feedback">) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-2xl content-start gap-6 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Feedback")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("Report a problem with a device or suggest how we can improve. Every message is read.")}
          </p>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Form searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Form({ searchParams }: Pick<PageProps<"/[lang]/feedback">, "searchParams">) {
  await requireUser();
  const params = await searchParams;
  const page = safePagePath(first(params.from));
  const link = productLinkFromPath(page);
  const found = link ? await findProductByLink(link) : null;
  const product = found
    ? await db.productModel.findFirst({
        where: { id: found.id, ...PUBLIC_PRODUCT },
        select: { id: true, name: true, articleNumber: true, modelDesignation: true, brand: { select: { name: true } } },
      })
    : null;
  return (
    <FeedbackForm
      page={page}
      initialKind={parseFeedbackKind(first(params.kind)) ?? "DEVICE_ISSUE"}
      initialProduct={product ? { ...product, brand: product.brand.name } : null}
    />
  );
}
