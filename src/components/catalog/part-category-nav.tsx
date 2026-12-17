// Stablo kategorija delova na stranici "Svi delovi": pogon > grupa > podgrupa, sa brojem delova.
// Prikazuju se samo kategorije koje imaju delove za trenutne filtere (brend, uređaj, pretraga, status).
// Grane se otvaraju bez JavaScripta (<details>); grana sa izabranom kategorijom je otvorena.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type PartCategoryNavNode = { id: string; parentId: string | null; name: string; count: number };

export function PartCategoryNav({
  nodes,
  selectedPath,
  href,
  allLabel,
  allCount,
  title,
  emptyText,
}: {
  /** Redom kao u stablu (roditelj pa deca), samo kategorije sa delovima. */
  nodes: PartCategoryNavNode[];
  /** ID-jevi od vrha do izabrane kategorije. */
  selectedPath: string[];
  href: (id: string | undefined) => string;
  allLabel: string;
  allCount: string;
  title: string;
  /** Kad nijedan deo (za trenutne filtere) nema kategoriju. */
  emptyText: string;
}) {
  const selected = selectedPath.at(-1);
  const children = (parentId: string | null) => nodes.filter((n) => n.parentId === parentId);

  const item = (node: PartCategoryNavNode, depth: number) => {
    const kids = children(node.id);
    const active = node.id === selected;
    const link = (
      <Link
        href={href(node.id)}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex min-w-0 flex-1 items-baseline justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent",
          active && "bg-accent font-medium text-foreground",
          depth === 0 && "font-medium",
        )}
      >
        <span className="min-w-0">{node.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{node.count}</span>
      </Link>
    );
    if (kids.length === 0) {
      return (
        <li key={node.id} className="flex items-center gap-0.5">
          <span className="w-5 shrink-0" aria-hidden />
          {link}
        </li>
      );
    }
    return (
      <li key={node.id}>
        <details open={selectedPath.includes(node.id)} className="group">
          <summary className="flex cursor-pointer list-none items-center gap-0.5 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            {link}
          </summary>
          <ul className="ml-3 grid gap-0.5 border-l pl-1">{kids.map((kid) => item(kid, depth + 1))}</ul>
        </details>
      </li>
    );
  };

  return (
    <nav aria-label={title} className="grid content-start gap-2 rounded-xl border bg-card p-3 text-sm">
      <h2 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      <Link
        href={href(undefined)}
        aria-current={!selected ? "true" : undefined}
        className={cn("flex items-baseline justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent", !selected && "bg-accent font-medium")}
      >
        <span>{allLabel}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{allCount}</span>
      </Link>
      {nodes.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="grid gap-0.5">{children(null).map((node) => item(node, 0))}</ul>
      )}
    </nav>
  );
}
