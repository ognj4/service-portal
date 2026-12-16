import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteAttributeDefinition, saveAttributeDefinition } from "@/app/[lang]/admin/specifications/actions";
import { AttributeDefinitionForm } from "@/components/admin/attribute-definition-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Specification field", "Admin");

type Props = PageProps<"/[lang]/admin/categories/[id]/fields/[fieldId]">;

export default async function FieldPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <Field params={props.params} />
      </Suspense>
    </div>
  );
}

async function Field({ params }: { params: Props["params"] }) {
  const t = await getT();
  await requireAdmin();
  const { id, fieldId } = await params;
  const field = await db.attributeDefinition.findFirst({
    where: { id: fieldId, categoryId: id },
    include: { category: { select: { id: true, name: true } }, _count: { select: { values: true } } },
  });
  if (!field) notFound();
  const used = field._count.values;

  return (
    <>
      <Link href={`/admin/categories/${field.category.id}`} className="text-sm text-muted-foreground hover:underline">
        ← {field.category.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        <span className="text-muted-foreground">{field.category.name} › </span>
        {field.label}
      </h1>
      {used > 0 && (
        <p className="text-sm text-muted-foreground">
          {t("Products with a value for this field: {count}. Its type cannot change.", { count: used })}
        </p>
      )}
      <AttributeDefinitionForm
        key={field.id}
        action={saveAttributeDefinition.bind(null, field.category.id)}
        initial={field}
        cancelHref={`/admin/categories/${field.category.id}`}
      />
      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">{t("Delete field")}</h2>
        <p className="text-sm text-muted-foreground">
          {used > 0
            ? t("Only a field without values can be deleted. Clear it on those products ({count}) first.", { count: used })
            : t("Deletes the field permanently. This cannot be undone.")}
        </p>
        <DeleteButton
          action={deleteAttributeDefinition.bind(null, field.category.id, field.id)}
          disabled={used > 0}
          confirmText={t("Delete the field {name} permanently?", { name: field.label })}
        />
      </section>
    </>
  );
}
