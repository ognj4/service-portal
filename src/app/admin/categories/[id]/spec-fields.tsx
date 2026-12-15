// Odeljak "Specification fields" na stranici kategorije: nasleđena polja (od kategorija iznad)
// i sopstvena polja ove kategorije.
import Link from "next/link";
import { db } from "@/lib/db";
import { DATA_TYPE_LABELS, ancestorChain } from "@/lib/catalog/attributes";
import { Button } from "@/components/ui/button";
import { Collapsible } from "@/components/admin/form-layout";

export async function SpecFields({ categoryId }: { categoryId: string }) {
  const categories = await db.category.findMany({ select: { id: true, parentId: true, name: true } });
  const chain = ancestorChain(categories, categoryId);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const definitions = await db.attributeDefinition.findMany({
    where: { categoryId: { in: chain } },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  const inherited = chain
    .filter((id) => id !== categoryId)
    .flatMap((id) => definitions.filter((d) => d.categoryId === id));
  const own = definitions.filter((d) => d.categoryId === categoryId);

  return (
    <Collapsible
      title="Specification fields"
      summary={`${own.length} own · ${inherited.length} inherited`}
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            Fields that products in this category fill in, e.g. power or weight. Subcategories inherit them.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/admin/categories/${categoryId}/fields/new`}>+ Field</Link>
        </Button>
      </div>
      {own.length + inherited.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No specification fields yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Required</th>
                <th className="px-4 py-3 font-medium">From</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...inherited, ...own].map((d) => {
                const isOwn = d.categoryId === categoryId;
                return (
                  <tr key={d.id} className={isOwn ? undefined : "text-muted-foreground"}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/categories/${d.categoryId}/fields/${d.id}`} className="font-medium hover:underline">
                        {d.label}
                      </Link>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{d.key}</span>
                    </td>
                    <td className="px-4 py-3">
                      {DATA_TYPE_LABELS[d.dataType]}
                      {d.unit && ` (${d.unit})`}
                      {d.dataType === "SELECT" && (
                        <div className="text-xs text-muted-foreground">{d.options.join(", ")}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">{d.required ? "Yes" : "No"}</td>
                    <td className="px-4 py-3">{isOwn ? "This category" : `Inherited from ${names.get(d.categoryId)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Collapsible>
  );
}
