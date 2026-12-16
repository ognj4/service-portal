import { getT } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import type { UserStatus } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

const STYLES: Record<UserStatus, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  ACTIVE: "bg-green-600/15 text-green-700 dark:text-green-400",
  DEACTIVATED: "bg-muted text-muted-foreground",
};

export const STATUS_LABELS = {
  PENDING: "Pending",
  ACTIVE: "Active",
  DEACTIVATED: "Deactivated",
} as const satisfies Record<UserStatus, MessageKey>;

export async function StatusBadge({ status }: { status: UserStatus }) {
  const t = await getT();
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", STYLES[status])}>
      {t(STATUS_LABELS[status])}
    </span>
  );
}
