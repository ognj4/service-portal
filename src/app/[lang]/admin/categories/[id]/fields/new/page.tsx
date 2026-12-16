import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { saveAttributeDefinition } from "@/app/[lang]/admin/specifications/actions";
import { AttributeDefinitionForm } from "@/components/admin/attribute-definition-form";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New specification field", "Admin");

type Props = PageProps<"/[lang]/admin/categories/[id]/fields/new">;

export default async function NewFieldPage(props: Props) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewField params={props.params} />
      </Suspense>
    </div>
  );
}

async function NewField({ params }: { params: Props["params"] }) {
  const t = await getT();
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
      <h1 className="text-2xl font-semibold tracking-tight">{t("New specification field for {name}", { name: category.name })}</h1>
      <AttributeDefinitionForm
        key={category.id}
        action={saveAttributeDefinition.bind(null, category.id)}
        initial={{ sortOrder: category._count.attributes }}
        cancelHref={`/admin/categories/${category.id}`}
      />
    </>
  );
}
