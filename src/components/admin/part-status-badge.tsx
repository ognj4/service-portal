"use client";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { PART_STATUS_LABELS } from "@/lib/parts/parts";
import type { PartStatus } from "@/generated/prisma/enums";

const STYLES: Record<PartStatus, string> = {
  ACTIVE: "bg-green-600/15 text-green-700",
  DISCONTINUED: "bg-amber-500/15 text-amber-700",
  ARCHIVED: "bg-muted text-muted-foreground",
};

export function PartStatusBadge({ status }: { status: PartStatus }) {
  const t = useT();
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STYLES[status])}>
      {t(PART_STATUS_LABELS[status])}
    </span>
  );
}
