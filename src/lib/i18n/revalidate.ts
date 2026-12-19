// revalidatePath for all languages: pages really live at /sr/..., /en/... and /sl/...
// (the proxy adds the language to the URL), so "/admin/products" has to be refreshed in all three.
import { revalidatePath as nextRevalidatePath } from "next/cache";
import { LOCALES } from "./config";

export function revalidatePath(path: string, type?: "layout" | "page"): void {
  for (const locale of LOCALES) {
    nextRevalidatePath(path === "/" ? `/${locale}` : `/${locale}${path}`, type);
  }
}
