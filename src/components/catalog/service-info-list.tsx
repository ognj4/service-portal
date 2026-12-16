// Lista servisnih informacija za korisnike: broj, naslov, vrsta, datum i dugmad za fajl.
// Koristi se na stranici Service info i na stranici uređaja.
import Link from "next/link";
import { Download, Eye } from "lucide-react";
import { formatIssueDate } from "@/lib/documents/documents";
import { SERVICE_INFO_TYPE_LABELS } from "@/lib/service-info/service-info";
import type { ServiceInfoType } from "@/generated/prisma/enums";
import { getT } from "@/lib/i18n/server";

export type ServiceInfoItem = {
  id: string;
  number: string;
  title: string;
  type: ServiceInfoType;
  issueDate: Date | null;
  brand: { name: string } | null;
  file: { id: string; mimeType: string } | null;
};

const buttonClass =
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm font-medium hover:border-primary";

export async function ServiceInfoList({ items, showBrand }: { items: ServiceInfoItem[]; showBrand?: boolean }) {
  const t = await getT();
  return (
    <ul className="divide-y rounded-xl border">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-xs text-muted-foreground">{item.number}</span>
              <Link href={`/service-info/${item.id}`} className="font-medium hover:underline">
                {item.title}
              </Link>
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                t(SERVICE_INFO_TYPE_LABELS[item.type]),
                showBrand && item.brand?.name,
                item.issueDate && formatIssueDate(item.issueDate, t.locale),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {item.file && (
            <div className="flex gap-2">
              {item.file.mimeType === "application/pdf" && (
                <a href={`/api/files/${item.file.id}`} target="_blank" rel="noreferrer" className={buttonClass}>
                  <Eye className="size-4" aria-hidden /> {t("View")}
                </a>
              )}
              <a href={`/api/files/${item.file.id}?download`} className={buttonClass}>
                <Download className="size-4" aria-hidden /> {t("Download")}
              </a>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Polja za upit (Prisma select) koja lista koristi. */
export const SERVICE_INFO_ITEM_SELECT = {
  id: true,
  number: true,
  title: true,
  type: true,
  issueDate: true,
  brand: { select: { name: true } },
  file: { select: { id: true, mimeType: true } },
} as const;
