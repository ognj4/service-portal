// Bulk image upload: hundreds of images at once; the portal assigns them to devices and parts by the code in the file name.
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { BulkImages } from "@/components/admin/bulk-images";
import { keepOnlyProductImages, planBulkImages, uploadBulkImage } from "./actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Bulk images", "Products", "Admin");

export default async function BulkImagesPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm">
          <Link href="/admin/products" className="text-muted-foreground hover:underline">
            {t("Products")}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Bulk images")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Choose many images at once. Each file name is the article number of a product, or the part number of a part: the portal matches them and shows where each image goes before anything is uploaded.")}
        </p>
      </div>
      <details className="rounded-xl border p-4 text-sm">
        <summary className="cursor-pointer font-medium">{t("How to name the files")}</summary>
        <ul className="mt-3 grid list-disc gap-1 pl-5 text-muted-foreground">
          <li>
            <span className="text-foreground">052345.jpg</span>{t(": first image of the product with article number {number}.", { number: "052345" })}
          </li>
          <li>
            <span className="text-foreground">052345_2.jpg</span>, <span className="text-foreground">052345-3.jpg</span>{" "}
            {t("or")} <span className="text-foreground">052345 (4).jpg</span>
            {t(": second, third and fourth image, in that order.")}
          </li>
          <li>{t("Letters may be upper or lower case. A product is matched first; if there is none, a part with that number.")}</li>
          <li>{t("A part has one image: only the file with the lowest number is used, and it replaces the current image.")}</li>
          <li>{t("Images that a product already has, and the same file chosen twice, are skipped.")}</li>
        </ul>
      </details>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireAdmin();
  return <BulkImages plan={planBulkImages} upload={uploadBulkImage} keepOnly={keepOnlyProductImages} />;
}
