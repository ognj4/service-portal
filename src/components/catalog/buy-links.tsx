// Webshop links: a big "Buy" button for the viewer's country, and next to it small links
// for other countries with a country label (e.g. BA, SI). Everything opens in a new tab.
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ShopLink } from "@/lib/webshops/queries";
import { getT } from "@/lib/i18n/server";

export async function BuyLinks({ links }: { links: ShopLink[] }) {
  if (links.length === 0) return null;
  const t = await getT();
  const own = links.filter((l) => l.own);
  const other = links.filter((l) => !l.own);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {own.map((link) => (
        <Button key={link.webshop} asChild>
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            {t("Buy")}{own.length > 1 ? ` · ${link.webshop}` : ""} <ExternalLink />
          </a>
        </Button>
      ))}
      {other.length > 0 && (
        <span className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">{own.length > 0 ? t("Other markets:") : t("Buy in:")}</span>
          {other.map((link) => (
            <a
              key={link.webshop}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              title={link.webshop}
              className="rounded-md border px-2 py-0.5 text-xs font-medium hover:border-primary hover:text-primary"
            >
              {link.countries}
            </a>
          ))}
        </span>
      )}
    </div>
  );
}
