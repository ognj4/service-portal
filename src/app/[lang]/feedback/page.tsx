// Povratna informacija za vreme pilota: greška, pogrešan podatak ili predlog.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { requireUser } from "@/lib/auth/dal";
import { safePagePath } from "@/lib/feedback/validation";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Feedback");

export default async function FeedbackPage({ searchParams }: PageProps<"/[lang]/feedback">) {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-2xl content-start gap-6 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t("Send feedback")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("Found an error, missing data or have an idea? Tell us, every message is read.")}
          </p>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Form searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/[lang]/feedback">, "searchParams">) {
  await requireUser();
  const { from } = await searchParams;
  return <FeedbackForm page={safePagePath(Array.isArray(from) ? from[0] : from)} />;
}
