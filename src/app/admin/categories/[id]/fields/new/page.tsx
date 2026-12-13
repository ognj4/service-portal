import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { saveAttributeDefinition } from "@/app/admin/specifications/actions";
import { AttributeDefinitionForm } from "@/components/admin/attribute-definition-form";

export const metadata: Metadata = { title: "New specification field · Admin · Service Portal" };

type Props = PageProps<"/admin/categories/[id]/fields/new">;

export default function NewFieldPage(props: Props) {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewField params={props.params} />
      </Suspense>
    </div>
  );
}

async function NewField({ params }: { params: Props["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const category = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true, _count: { select: { attributes: true } } },
  });
  if (!category) notFound();

  return (
    <>
      <Link href={`/admin/categories/${category.id}`} className="text-sm text-muted-foreground hover:underline">
        ← {category.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New specification field for {category.name}</h1>
      <AttributeDefinitionForm
        key={category.id}
        action={saveAttributeDefinition.bind(null, category.id)}
        initial={{ sortOrder: category._count.attributes }}
        cancelHref={`/admin/categories/${category.id}`}
      />
    </>
  );
}
