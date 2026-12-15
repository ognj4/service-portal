// Delovi koji odgovaraju uređaju, a nisu u njegovoj listi delova (ručna kompatibilnost).
import Link from "next/link";
import { Puzzle } from "lucide-react";
import { SectionTitle } from "./section-title";
import { BuyLinks } from "./buy-links";
import { PartStatusBadge } from "@/components/admin/part-status-badge";
import type { ShopLink } from "@/lib/webshops/queries";
import { partPath } from "@/lib/catalog/links";
import type { PartStatus } from "@/generated/prisma/enums";

export function CompatiblePartsList({
  parts,
  shopLinks,
}: {
  parts: { id: string; slug: string; partNumber: string; name: string; status: PartStatus }[];
  shopLinks: Record<string, ShopLink[]>;
}) {
  if (parts.length === 0) return null;
  return (
    <section className="grid gap-3">
      <SectionTitle icon={Puzzle} color="violet">
        Other compatible parts
      </SectionTitle>
      <p className="text-sm text-muted-foreground">Parts that also fit this device but are not shown on its drawings.</p>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Part number</th>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {parts.map((part) => (
              <tr key={part.id}>
                <td className="px-4 py-2 font-mono">
                  <Link href={partPath(part)} className="hover:underline">
                    {part.partNumber}
                  </Link>
                </td>
                <td className="px-4 py-2">
                  <Link href={partPath(part)} className="hover:underline">
                    {part.name}
                  </Link>
                </td>
                <td className="px-4 py-2">
                  <PartStatusBadge status={part.status} />
                </td>
                <td className="px-4 py-2">
                  <BuyLinks links={shopLinks[part.id] ?? []} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
