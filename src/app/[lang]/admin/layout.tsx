// Raspored admin panela: zaglavlje, meni levo, sadržaj desno.
// Meni se prikazuje tek kad requireAdmin potvrdi ulogu. Ipak, svaka admin stranica i akcija
// i same zovu requireAdmin, jer raspored (layout) ne štiti stranice ispod sebe.
import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { requireAdmin } from "@/lib/auth/dal";
import { getT } from "@/lib/i18n/server";

export default function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 md:flex-row">
        <aside className="md:w-48 md:shrink-0">
          <Suspense>
            <AdminNav />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

async function AdminNav() {
  await requireAdmin();
  const t = await getT();
  const links = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/brands", label: "Brands" },
    { href: "/admin/categories", label: "Categories" },
    { href: "/admin/products", label: "Products" },
    { href: "/admin/documents", label: "Documents" },
    { href: "/admin/service-info", label: "Service info" },
    { href: "/admin/notifications", label: "Notifications" },
    { href: "/admin/slides", label: "News and home" },
    { href: "/admin/parts", label: "Parts" },
    { href: "/admin/webshops", label: "Webshops" },
    { href: "/admin/import", label: "Import" },
    { href: "/admin/data-quality", label: "Data quality" },
    { href: "/admin/feedback", label: "Feedback" },
    { href: "/admin/users", label: "Users" },
  ] as const;
  return (
    <nav className="flex gap-1 md:flex-col" aria-label={t("Admin")}>
      <p className="hidden px-3 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground md:block">
        {t("Admin")}
      </p>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="rounded-md px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          {t(link.label)}
        </Link>
      ))}
    </nav>
  );
}
