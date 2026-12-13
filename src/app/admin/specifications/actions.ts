"use server";
// Server Actions za specifikacije: polja po kategoriji, vrednosti na reviziji
// i kopiranje revizije u novu (sa specifikacijama i slikama).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { ATTRIBUTE_FIELDS, AttributeDefinitionSchema, parseAttributeInput } from "@/lib/catalog/attributes";
import { revisionSpecContext } from "./context";

export type DeleteState = { error?: string };

// ---------------------------------------------------------------------------
// Polja specifikacije (po kategoriji)
// ---------------------------------------------------------------------------

export async function saveAttributeDefinition(
  categoryId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "") || null;
  const values = formValues(formData, ATTRIBUTE_FIELDS);

  const parsed = AttributeDefinitionSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const data = parsed.data;

  const category = await db.category.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!category) return { message: "This category no longer exists.", values };

  const before = id
    ? await db.attributeDefinition.findFirst({
        where: { id, categoryId },
        include: { _count: { select: { values: true } } },
      })
    : null;
  if (id && !before) return { message: "This field no longer exists.", values };

  const taken = await db.attributeDefinition.findFirst({
    where: { categoryId, key: data.key, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (taken) return { errors: { key: ["This category already has a field with this key."] }, values };

  // Kad polje već ima unete vrednosti, ne sme da promeni tip niti da izgubi opciju koja se koristi.
  if (before && before._count.values > 0) {
    if (before.dataType !== data.dataType) {
      return {
        errors: { dataType: [`${before._count.values} revisions already have a value for this field. The type cannot change.`] },
        values,
      };
    }
    if (data.dataType === "SELECT") {
      const removed = before.options.filter((o) => !data.options.includes(o));
      if (removed.length > 0) {
        const used = await db.attributeValue.count({
          where: { attributeDefinitionId: before.id, valueText: { in: removed } },
        });
        if (used > 0) {
          return {
            errors: { options: [`"${removed.join('", "')}" is used by ${used} revisions and cannot be removed.`] },
            values,
          };
        }
      }
    }
  }

  const definition = id
    ? await db.attributeDefinition.update({ where: { id }, data })
    : await db.attributeDefinition.create({ data: { ...data, categoryId } });

  const snapshot = (d: typeof definition) => ({
    categoryId: d.categoryId,
    key: d.key,
    label: d.label,
    dataType: d.dataType,
    unit: d.unit,
    options: d.options,
    required: d.required,
  });
  await writeAudit({
    action: id ? "UPDATE" : "CREATE",
    entityType: "AttributeDefinition",
    entityId: definition.id,
    actorId: actor.id,
    before: before ? snapshot(before) : undefined,
    after: snapshot(definition),
    ipAddress: await clientIp(),
  });

  revalidatePath(`/admin/categories/${categoryId}`);
  redirect(`/admin/categories/${categoryId}`);
}

/** Brisanje polja, samo dok nijedna revizija nema vrednost za njega. */
export async function deleteAttributeDefinition(categoryId: string, id: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const definition = await db.attributeDefinition.findFirst({
    where: { id, categoryId },
    include: { _count: { select: { values: true } } },
  });
  if (!definition) redirect(`/admin/categories/${categoryId}`);
  if (definition._count.values > 0) {
    return { error: `${definition._count.values} revisions have a value for ${definition.label}. Clear those values first.` };
  }

  await db.attributeDefinition.delete({ where: { id } });
  await writeAudit({
    action: "DELETE",
    entityType: "AttributeDefinition",
    entityId: id,
    actorId: actor.id,
    before: { categoryId, key: definition.key, label: definition.label },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/categories/${categoryId}`);
  redirect(`/admin/categories/${categoryId}`);
}

// ---------------------------------------------------------------------------
// Vrednosti na reviziji
// ---------------------------------------------------------------------------

export type SpecState = FormState;

export async function saveRevisionSpecs(
  productId: string,
  revisionId: string,
  _prev: SpecState,
  formData: FormData,
): Promise<SpecState> {
  const actor = await requireAdmin();
  const revision = await db.productRevision.findFirst({
    where: { id: revisionId, productModelId: productId },
    select: { id: true, attributeValues: true },
  });
  const definitions = await revisionSpecContext(productId);
  if (!revision || !definitions) return { message: "This revision no longer exists." };

  const values: Record<string, string> = {};
  const errors: Record<string, string[]> = {};
  const parsed = new Map<string, ReturnType<typeof parseAttributeInput>>();
  for (const definition of definitions) {
    const field = `attr_${definition.id}`;
    values[field] = String(formData.get(field) ?? "");
    const result = parseAttributeInput(definition, values[field]);
    if (result && "error" in result) errors[field] = [result.error];
    else parsed.set(definition.id, result);
  }
  if (Object.keys(errors).length > 0) {
    return { errors, values, message: "Some specifications need fixing." };
  }

  await db.$transaction(
    definitions.map((definition) => {
      const value = parsed.get(definition.id);
      const where = {
        productRevisionId_attributeDefinitionId: { productRevisionId: revisionId, attributeDefinitionId: definition.id },
      };
      return value && !("error" in value)
        ? db.attributeValue.upsert({
            where,
            create: { ...value, productRevisionId: revisionId, attributeDefinitionId: definition.id },
            update: value,
          })
        : db.attributeValue.deleteMany({ where: where.productRevisionId_attributeDefinitionId });
    }),
  );
  await db.productModel.update({ where: { id: productId }, data: { updatedById: actor.id } });

  await writeAudit({
    action: "UPDATE",
    entityType: "ProductRevision",
    entityId: revisionId,
    actorId: actor.id,
    before: {
      specifications: Object.fromEntries(
        revision.attributeValues.map((v) => [v.attributeDefinitionId, v.valueText ?? v.valueNumber ?? v.valueBoolean]),
      ),
    },
    after: {
      specifications: Object.fromEntries(
        [...parsed].map(([id, v]) => [id, v && !("error" in v) ? (v.valueText ?? v.valueNumber ?? v.valueBoolean) : null]),
      ),
    },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/admin/products/${productId}/revisions/${revisionId}`);
  return { success: true, message: "Specifications saved.", values };
}

// ---------------------------------------------------------------------------
// Kopiranje revizije
// ---------------------------------------------------------------------------

/**
 * Nova revizija kao kopija postojeće: godine, napomene, specifikacije i slike.
 * Nova je uvek nacrt (Draft). Slike dele iste fajlove, pa se ništa ne šalje ponovo.
 */
export async function copyRevision(
  productId: string,
  revisionId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const values = { label };
  if (!label) return { errors: { label: ["Enter a label for the new revision."] }, values };
  if (label.length > 50) return { errors: { label: ["Label is too long."] }, values };

  const source = await db.productRevision.findFirst({
    where: { id: revisionId, productModelId: productId },
    include: { attributeValues: true, images: true },
  });
  if (!source) return { message: "This revision no longer exists.", values };
  const taken = await db.productRevision.findFirst({ where: { productModelId: productId, label }, select: { id: true } });
  if (taken) return { errors: { label: ["This product already has a revision with this label."] }, values };

  const maxOrder = await db.productRevision.aggregate({ where: { productModelId: productId }, _max: { sortOrder: true } });
  const copy = await db.$transaction(async (tx) => {
    const created = await tx.productRevision.create({
      data: {
        productModelId: productId,
        label,
        yearFrom: source.yearFrom,
        yearTo: source.yearTo,
        notes: source.notes,
        lifecycleStatus: source.lifecycleStatus,
        publishStatus: "DRAFT",
        sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
      },
    });
    await tx.attributeValue.createMany({
      data: source.attributeValues.map((v) => ({
        productRevisionId: created.id,
        attributeDefinitionId: v.attributeDefinitionId,
        valueText: v.valueText,
        valueNumber: v.valueNumber,
        valueBoolean: v.valueBoolean,
      })),
    });
    await tx.productImage.createMany({
      data: source.images.map((i) => ({
        productRevisionId: created.id,
        fileId: i.fileId,
        alt: i.alt,
        sortOrder: i.sortOrder,
        isPrimary: i.isPrimary,
      })),
    });
    return created;
  });

  await writeAudit({
    action: "CREATE",
    entityType: "ProductRevision",
    entityId: copy.id,
    actorId: actor.id,
    after: { productModelId: productId, label, copiedFrom: source.label },
    ipAddress: await clientIp(),
  });
  revalidatePath(`/admin/products/${productId}`);
  redirect(`/admin/products/${productId}/revisions/${copy.id}`);
}
