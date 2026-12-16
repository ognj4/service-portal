// Delovi koji odgovaraju uređaju, a nisu u njegovoj listi delova (ručna kompatibilnost).
import Link from "next/link";
import { Puzzle } from "lucide-react";
import { SectionTitle } from "./section-title";
import { BuyButton } from "./buy-button";
import { StatusPill } from "./status-pill";
import type { ShopLink } from "@/lib/webshops/queries";
import { partPath } from "@/lib/catalog/links";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import type { PartStatus } from "@/generated/prisma/enums";
import { getT } from "@/lib/i18n/server";

export async function CompatiblePartsList({
  id,
  parts,
  shopLinks,
}: {
  id?: string;
  parts: { id: string; slug: string; partNumber: string; name: string; status: PartStatus }[];
  shopLinks: Record<string, ShopLink[]>;
}) {
  if (parts.length === 0) return null;
  const t = await getT();
  return (
    <section id={id} className="grid scroll-mt-20 gap-3">
      <div className="grid gap-1">
        <SectionTitle icon={Puzzle} count={parts.length}>
          {t("Other compatible parts")}
        </SectionTitle>
        <p className="text-sm text-muted-foreground">{t("Parts that also fit this device but are not shown on its drawings.")}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">{t("Part number")}</th>
              <th className="px-4 py-2 font-medium">{t("Name")}</th>
              <th className="px-4 py-2 font-medium">{t("Status")}</th>
              <th className="px-4 py-2 text-right font-medium">{t("Webshop")}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {parts.map((part) => (
              <tr key={part.id}>
                <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                  <Link href={partPath(part)} className="hover:text-primary hover:underline">
                    {part.partNumber}
                  </Link>
                </td>
                <td className="px-4 py-2.5 font-medium">
                  <Link href={partPath(part)} className="hover:text-primary hover:underline">
                    {part.name}
                  </Link>
                </td>
                <td className="px-4 py-2.5">
                  <StatusPill active={part.status === "ACTIVE"}>{t(PART_STATUS_LABELS[part.status])}</StatusPill>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <BuyButton links={shopLinks[part.id] ?? []} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
