import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { saveHomeSlide } from "../actions";
import { HomeSlideForm } from "@/components/admin/home-slide-form";

export const metadata: Metadata = { title: "New slide · Admin · Service Portal" };

export default function NewHomeSlidePage() {
  return (
    <div className="grid gap-6">
      <Link href="/admin/slides" className="text-sm text-muted-foreground hover:underline">
        ← All slides
      </Link>
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">New slide</h1>
        <p className="text-sm text-muted-foreground">After saving you can add the image.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewSlideForm />
      </Suspense>
    </div>
  );
}

async function NewSlideForm() {
  await requireAdmin();
  return <HomeSlideForm action={saveHomeSlide.bind(null, null)} submitLabel="Save and add image" />;
}
