"use server";
// Server Actions za specifikacije: polja po kategoriji i vrednosti na uređaju.
import { revalidatePath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/auth/validation";
import { ATTRIBUTE_FIELDS, AttributeDefinitionSchema, parseAttributeInput } from "@/lib/catalog/attributes";
import { productSpecContext } from "./context";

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
        errors: { dataType: [`Products with a value for this field: ${before._count.values}. The type cannot change.`] },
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
            errors: { options: [`"${removed.join('", "')}" is used by products (${used}) and cannot be removed.`] },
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

/** Brisanje polja, samo dok nijedan uređaj nema vrednost za njega. */
export async function deleteAttributeDefinition(categoryId: string, id: string): Promise<DeleteState> {
  const actor = await requireAdmin();
  const definition = await db.attributeDefinition.findFirst({
    where: { id, categoryId },
    include: { _count: { select: { values: true } } },
  });
  if (!definition) redirect(`/admin/categories/${categoryId}`);
  if (definition._count.values > 0) {
    return { error: `Products with a value for ${definition.label}: ${definition._count.values}. Clear those values first.` };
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
// Vrednosti na uređaju
// ---------------------------------------------------------------------------

export type SpecState = FormState;

export async function saveProductSpecs(productId: string, _prev: SpecState, formData: FormData): Promise<SpecState> {
  const actor = await requireAdmin();
  const product = await db.productModel.findUnique({
    where: { id: productId },
    select: { id: true, attributeValues: true },
  });
  const definitions = await productSpecContext(productId);
  if (!product || !definitions) return { message: "This product no longer exists." };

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
        productModelId_attributeDefinitionId: { productModelId: productId, attributeDefinitionId: definition.id },
      };
      return value && !("error" in value)
        ? db.attributeValue.upsert({
            where,
            create: { ...value, productModelId: productId, attributeDefinitionId: definition.id },
            update: value,
          })
        : db.attributeValue.deleteMany({ where: where.productModelId_attributeDefinitionId });
    }),
  );
  await db.productModel.update({ where: { id: productId }, data: { updatedById: actor.id } });

  await writeAudit({
    action: "UPDATE",
    entityType: "ProductModel",
    entityId: productId,
    actorId: actor.id,
    before: {
      specifications: Object.fromEntries(
        product.attributeValues.map((v) => [v.attributeDefinitionId, v.valueText ?? v.valueNumber ?? v.valueBoolean]),
      ),
    },
    after: {
      specifications: Object.fromEntries(
        [...parsed].map(([id, v]) => [id, v && !("error" in v) ? (v.valueText ?? v.valueNumber ?? v.valueBoolean) : null]),
      ),
    },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/admin/products/${productId}`);
  return { success: true, message: "Specifications saved.", values };
}
