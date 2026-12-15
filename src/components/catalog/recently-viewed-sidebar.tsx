// Nedavno gledani uređaji u uskom bočnom panelu desno. Vidi se samo na širokim ekranima;
// na telefonu i tabletu početna strana i dalje ima običan odeljak "Recently viewed".
import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { Package } from "lucide-react";
import { FramedImage } from "@/components/framed-image";
import { CollapsibleSidePanel } from "@/components/catalog/collapsible-side-panel";
import { Button } from "@/components/ui/button";
import { clearRecentlyViewed } from "@/app/favorites/actions";
import { requireUser } from "@/lib/auth/dal";
import { recentProducts } from "@/lib/catalog/personal";
import { productPath } from "@/lib/catalog/links";
import { RECENT_PANEL_COOKIE } from "@/lib/catalog/recent-panel";
import { cn } from "@/lib/utils";

const SIDEBAR_COUNT = 12;

export function RecentlyViewedSidebar({ currentId, className }: { currentId?: string; className?: string }) {
  return (
    <Suspense>
      <Panel currentId={currentId} className={className} />
    </Suspense>
  );
}

async function Panel({ currentId, className }: { currentId?: string; className?: string }) {
  const user = await requireUser();
  const [products, cookieStore] = await Promise.all([recentProducts(user.id, SIDEBAR_COUNT), cookies()]);
  if (products.length === 0) return null;
  const open = cookieStore.get(RECENT_PANEL_COOKIE)?.value !== "closed";

  return (
    <aside aria-label="Recently viewed" className={cn("hidden shrink-0 lg:block", className)}>
      <div className="sticky top-4">
        <CollapsibleSidePanel title="Recently viewed" defaultOpen={open}>
          <ul className="grid gap-0.5 overflow-y-auto p-1.5">
            {products.map((product) => {
              const fileId = product.coverFileId ?? product.images[0]?.fileId;
              const current = product.id === currentId;
              return (
                <li key={product.id}>
                  <Link
                    href={productPath(product)}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-lg p-1.5 transition hover:bg-muted",
                      current && "bg-muted",
                    )}
                  >
                    {fileId ? (
                      <FramedImage fileId={fileId} alt="" ratio="square" sizes="48px" className="size-12 shrink-0 rounded-md border" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-md border bg-stone-100 text-stone-400">
                        <Package className="size-5" aria-hidden />
                      </span>
                    )}
                    <span className="grid min-w-0">
                      <span className={cn("truncate text-sm font-medium group-hover:text-primary", current && "text-primary")}>
                        {product.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {product.brand.name} · {product.modelDesignation}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <form action={clearRecentlyViewed} className="border-t p-1.5">
            <Button type="submit" variant="ghost" size="sm" className="w-full text-muted-foreground">
              Clear history
            </Button>
          </form>
        </CollapsibleSidePanel>
      </div>
    </aside>
  );
}
