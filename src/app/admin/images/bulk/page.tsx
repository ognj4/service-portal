// Masovni upload slika: stotine slika odjednom, portal ih po šifri iz naziva fajla dodeli uređajima i delovima.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { BulkImages } from "@/components/admin/bulk-images";
import { keepOnlyProductImages, planBulkImages, uploadBulkImage } from "./actions";

export const metadata: Metadata = { title: "Bulk images · Products · Admin · Service Portal" };

export default function BulkImagesPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm">
          <Link href="/admin/products" className="text-muted-foreground hover:underline">
            Products
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Bulk images</h1>
        <p className="text-sm text-muted-foreground">
          Choose many images at once. Each file name is the article number of a product, or the part number of a part: the
          portal matches them and shows where each image goes before anything is uploaded.
        </p>
      </div>
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">How to name the files</summary>
        <ul className="mt-3 grid list-disc gap-1 pl-5 text-muted-foreground">
          <li>
            <span className="text-foreground">052345.jpg</span>: first image of the product with article number 052345.
          </li>
          <li>
            <span className="text-foreground">052345_2.jpg</span>, <span className="text-foreground">052345-3.jpg</span> or{" "}
            <span className="text-foreground">052345 (4).jpg</span>: second, third and fourth image, in that order.
          </li>
          <li>Letters may be upper or lower case. A product is matched first; if there is none, a part with that number.</li>
          <li>A part has one image: only the file with the lowest number is used, and it replaces the current image.</li>
          <li>Images that a product already has, and the same file chosen twice, are skipped.</li>
        </ul>
      </details>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireAdmin();
  return <BulkImages plan={planBulkImages} upload={uploadBulkImage} keepOnly={keepOnlyProductImages} />;
}
