// Raspored admin panela: zaglavlje, meni levo, sadržaj desno.
// Na telefonu (ispod md) meni je dugme "Admin meni" iznad sadržaja koje otvara bočni panel.
// Meni se prikazuje tek kad requireContributor potvrdi ulogu. Serviser vidi samo svoje objave
// (servisne informacije, dokumenti, obaveštenja). Ipak, svaka admin stranica i akcija i same
// proveravaju ulogu (requireAdmin ili requireContributor), jer raspored (layout) ne štiti stranice ispod sebe.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { AdminNav } from "@/components/admin/admin-nav";

export default function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6 md:flex-row md:gap-6 md:py-8">
        <aside className="md:w-48 md:shrink-0">
          <Suspense>
            <AdminNavGate />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

async function AdminNavGate() {
  const user = await requireContributor();
  return <AdminNav limited={!canAccessAdmin(user.role)} />;
}
