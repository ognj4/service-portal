"use client";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import type { RecordStatus } from "@/generated/prisma/enums";

export function RecordStatusBadge({ status }: { status: RecordStatus }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
        status === "ACTIVE" ? "bg-green-600/15 text-green-700" : "bg-muted text-muted-foreground",
      )}
    >
      {status === "ACTIVE" ? t("Active") : t("Archived")}
    </span>
  );
}
