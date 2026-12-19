"use server";
// Server Actions for Excel/CSV import: check (preview) and import after confirmation.
// The browser sends the same file both times; the server reads and checks it again each time.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { applyImport, ImportFileError, previewImport, type ImportPreview } from "@/lib/import/import";

export type ImportState = { preview?: ImportPreview; applied?: boolean; message?: string; error?: string };

function readForm(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  return { file, options: { replaceLists: formData.get("replaceLists") === "on" } };
}

function fileError(error: unknown): ImportState {
  if (error instanceof ImportFileError) return { error: error.message };
  throw error;
}

export async function checkImportFile(formData: FormData): Promise<ImportState> {
  await requireAdmin();
  const input = readForm(formData);
  if (!input) return { error: "Choose a file." };
  try {
    return { preview: await previewImport(input.file, input.options) };
  } catch (error) {
    return fileError(error);
  }
}

export async function runImportFile(formData: FormData): Promise<ImportState> {
  const actor = await requireAdmin();
  const input = readForm(formData);
  if (!input) return { error: "Choose a file." };
  try {
    const result = await applyImport(input.file, input.options, String(formData.get("sha256") ?? ""), {
      id: actor.id,
      ipAddress: await clientIp(),
    });
    if (result.applied) {
      for (const path of ["/admin/brands", "/admin/categories", "/admin/products", "/admin/parts", "/admin/webshops", "/admin/import"]) revalidatePath(path);
      revalidatePath("/", "layout");
    }
    return result.applied ? { applied: true, message: result.message, preview: result.preview } : { preview: result.preview, error: result.message };
  } catch (error) {
    return fileError(error);
  }
}
