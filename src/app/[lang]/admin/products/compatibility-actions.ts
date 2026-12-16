"use server";
// Server Actions za kompatibilne delove uređaja: dodavanje više delova odjednom (lista šifara)
// i uklanjanje jednog dela. Ovo su ručne veze; delovi iz liste delova uređaja odgovaraju i bez njih.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import type { FormState } from "@/lib/auth/validation";
import { MAX_COMPATIBLE_PRODUCTS, splitCodeList } from "@/lib/parts/compatibility";

const MAX_CODES = 1000;

export async function addCompatibleParts(productId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireAdmin();
  const text = String(formData.get("partNumbers") ?? "");
  const values = { partNumbers: text };
  const codes = splitCodeList(text, (code) => code.toUpperCase());
  if (codes.length === 0) return { errors: { partNumbers: ["Enter at least one part number."] }, values };
  if (codes.length > MAX_CODES) return { errors: { partNumbers: [`Enter at most ${MAX_CODES} part numbers at once.`] }, values };

  const product = await db.productModel.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return { message: "This product no longer exists.", values };

  const parts = await db.sparePart.findMany({
    where: { partNumber: { in: codes, mode: "insensitive" } },
    select: { id: true, partNumber: true, _count: { select: { compatibleProducts: true } } },
  });
  const found = new Set(parts.map((p) => p.partNumber.toUpperCase()));
  const missing = codes.filter((code) => !found.has(code));
  if (missing.length) {
    return {
      errors: { partNumbers: [`Not found: ${missing.slice(0, 20).join(", ") + (missing.length > 20 ? "…" : "")}. Add these parts first or remove them from the list.`] },
      values,
    };
  }
  const full = parts.filter((p) => p._count.compatibleProducts >= MAX_COMPATIBLE_PRODUCTS);
  if (full.length) {
    return { errors: { partNumbers: [`Already compatible with ${MAX_COMPATIBLE_PRODUCTS} devices: ${full.map((p) => p.partNumber).join(", ")}.`] }, values };
  }

  const created = await db.partCompatibility.createMany({
    data: parts.map((p) => ({ partId: p.id, productModelId: productId })),
    skipDuplicates: true,
  });
  await writeAudit({
    action: "UPDATE",
    entityType: "ProductModel",
    entityId: productId,
    actorId: actor.id,
    after: { compatiblePartsAdded: parts.map((p) => p.partNumber) },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${productId}`);
  const already = parts.length - created.count;
  return {
    success: true,
    message: already
      ? `Added parts: ${created.count}. Already on the list: ${already}.`
      : `Added parts: ${created.count}.`,
  };
}

export async function removeCompatiblePart(productId: string, partId: string): Promise<void> {
  const actor = await requireAdmin();
  const removed = await db.partCompatibility.deleteMany({ where: { productModelId: productId, partId } });
  if (removed.count) {
    await writeAudit({
      action: "UPDATE",
      entityType: "ProductModel",
      entityId: productId,
      actorId: actor.id,
      before: { compatiblePartRemoved: partId },
      ipAddress: await clientIp(),
    });
  }
  revalidatePath(`/admin/products/${productId}`);
}
