import { cn } from "@/lib/utils";
import { PUBLISH_LABELS } from "@/lib/catalog/product";
import type { PublishStatus } from "@/generated/prisma/enums";

const STYLES: Record<PublishStatus, string> = {
  DRAFT: "bg-amber-500/15 text-amber-700",
  PUBLISHED: "bg-green-600/15 text-green-700",
  ARCHIVED: "bg-muted text-muted-foreground",
};

export function PublishStatusBadge({ status }: { status: PublishStatus }) {
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STYLES[status])}>
      {PUBLISH_LABELS[status]}
    </span>
  );
}
