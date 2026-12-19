"use client";
// Visibility label: "Public" or "Internal" (employees, technicians and admins only).
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import type { Visibility } from "@/generated/prisma/enums";

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        visibility === "INTERNAL" ? "bg-sky-600/15 text-sky-800" : "bg-muted text-muted-foreground",
      )}
    >
      {visibility === "INTERNAL" ? t("Internal") : t("Public")}
    </span>
  );
}
