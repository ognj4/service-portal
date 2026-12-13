import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteAttributeDefinition, saveAttributeDefinition } from "@/app/admin/specifications/actions";
import { AttributeDefinitionForm } from "@/components/admin/attribute-definition-form";
import { DeleteButton } from "@/components/admin/delete-button";

export const metadata: Metadata = { title: "Specification field · Admin · Service Portal" };

type Props = PageProps<"/admin/categories/[id]/fields/[fieldId]">;

export default function FieldPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Field params={props.params} />
      </Suspense>
    </div>
  );
}

async function Field({ params }: { params: Props["params"] }) {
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
          {used} revisions have a value for this field, so its type cannot change.
        </p>
      )}
      <AttributeDefinitionForm
        key={field.id}
        action={saveAttributeDefinition.bind(null, field.category.id)}
        initial={field}
        cancelHref={`/admin/categories/${field.category.id}`}
      />
      <section className="grid max-w-xl gap-2 border-t pt-6">
        <h2 className="font-medium">Delete field</h2>
        <p className="text-sm text-muted-foreground">
          {used > 0
            ? `Only a field without values can be deleted. Clear it on those ${used} revisions first.`
            : "Deletes the field permanently. This cannot be undone."}
        </p>
        <DeleteButton
          action={deleteAttributeDefinition.bind(null, field.category.id, field.id)}
          disabled={used > 0}
          confirmText={`Delete the field ${field.label} permanently?`}
        />
      </section>
    </>
  );
}
