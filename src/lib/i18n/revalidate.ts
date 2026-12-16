// revalidatePath za sve jezike: stranice su stvarno na /sr/..., /en/... i /sl/...
// (proxy dodaje jezik u adresu), pa "/admin/products" mora da se osveži u sve tri verzije.
import { revalidatePath as nextRevalidatePath } from "next/cache";
import { LOCALES } from "./config";

export function revalidatePath(path: string, type?: "layout" | "page"): void {
  for (const locale of LOCALES) {
    nextRevalidatePath(path === "/" ? `/${locale}` : `/${locale}${path}`, type);
  }
}
