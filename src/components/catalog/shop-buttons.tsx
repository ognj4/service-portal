// Dugmad ka webshopovima u listi delova: po jedno dugme za svaki webshop (zemlju), sa oznakom
// zemlje (npr. RS, SI). Webshop zemlje korisnika je istaknut. Sve se otvara u novom tabu.
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ShopLink } from "@/lib/webshops/queries";

export function ShopButtons({ links, title }: { links: ShopLink[]; title: (shop: string) => string }) {
  if (links.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap justify-end gap-1.5 xl:flex-nowrap">
      {links.map((link) => (
        <a
          key={link.webshop}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          title={title(link.webshop)}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shadow-xs transition-colors",
            link.own
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border bg-card hover:border-primary hover:text-primary",
          )}
        >
          {link.countries}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      ))}
    </div>
  );
}
