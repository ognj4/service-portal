// Povratna informacija za vreme pilota: greška, pogrešan podatak ili predlog.
import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { requireUser } from "@/lib/auth/dal";
import { safePagePath } from "@/lib/feedback/validation";

export const metadata: Metadata = { title: "Feedback · Service Portal" };

export default function FeedbackPage({ searchParams }: PageProps<"/feedback">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-2xl content-start gap-6 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Send feedback</h1>
          <p className="text-sm text-muted-foreground">
            Found an error, missing data or have an idea? Tell us, every message is read.
          </p>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Form searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/feedback">, "searchParams">) {
  await requireUser();
  const { from } = await searchParams;
  return <FeedbackForm page={safePagePath(Array.isArray(from) ? from[0] : from)} />;
}
