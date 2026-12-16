// Niska kartica podkategorije: mala ikonica, naziv i broj uređaja. Bez slike, da sve
// podkategorije stanu na jedan ekran i da se lako pregledaju.
import Link from "next/link";
import { ChevronRight, Folder } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export async function CategoryTile({
  href,
  title,
  description,
  count,
}: {
  href: string;
  title: string;
  description?: string | null;
  count?: number;
}) {
  const t = await getT();
  return (
    <Link
      href={href}
      title={description ?? undefined}
      className="group flex h-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 shadow-sm transition hover:border-primary hover:shadow-md"
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
        aria-hidden
      >
        <Folder className="size-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium leading-snug group-hover:text-primary">{title}</span>
      {count !== undefined && (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground" aria-label={t.n(count, "{n} devices")}>
          {count}
        </span>
      )}
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-primary"
        aria-hidden
      />
    </Link>
  );
}
