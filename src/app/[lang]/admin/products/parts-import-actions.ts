"use server";
// Parts list import from Excel/CSV on one device's "Spare parts" tab: check and import.
// Same flow as the general import, but all rows go to this device. New parts also show up in the list of all parts.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { applyImport, ImportFileError, previewImport } from "@/lib/import/import";
import type { ImportState } from "@/app/[lang]/admin/import/actions";

async function readForm(productId: string, formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file." };
  const product = await db.productModel.findUnique({ where: { id: productId }, select: { articleNumber: true } });
  if (!product) return { error: "Product not found." };
  return { file, options: { replaceLists: formData.get("replaceLists") === "on" }, scope: { articleNumber: product.articleNumber } };
}

function fileError(error: unknown): ImportState {
  if (error instanceof ImportFileError) return { error: error.message };
  throw error;
}

export async function checkProductPartsFile(productId: string, formData: FormData): Promise<ImportState> {
  await requireAdmin();
  const input = await readForm(productId, formData);
  if ("error" in input) return { error: input.error };
  try {
    return { preview: await previewImport(input.file, input.options, input.scope) };
  } catch (error) {
    return fileError(error);
  }
}

export async function runProductPartsFile(productId: string, formData: FormData): Promise<ImportState> {
  const actor = await requireAdmin();
  const input = await readForm(productId, formData);
  if ("error" in input) return { error: input.error };
  try {
    const result = await applyImport(
      input.file,
      input.options,
      String(formData.get("sha256") ?? ""),
      { id: actor.id, ipAddress: await clientIp() },
      input.scope,
    );
    if (result.applied) {
      for (const path of [`/admin/products/${productId}`, "/admin/products", "/admin/parts"]) revalidatePath(path);
      revalidatePath("/", "layout");
    }
    return result.applied ? { applied: true, message: result.message, preview: result.preview } : { preview: result.preview, error: result.message };
  } catch (error) {
    return fileError(error);
  }
}
