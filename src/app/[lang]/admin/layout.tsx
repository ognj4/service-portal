// Admin panel layout: header, menu on the left, content on the right.
// On phones (below md) the menu is an "Admin menu" button above the content that opens a side panel.
// The menu shows only after requireContributor confirms the role. Technicians see only their own posts
// (service info, documents, notifications). Still, every admin page and action checks the role
// itself (requireAdmin or requireContributor), because a layout doesn't protect the pages below it.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { requireContributor } from "@/lib/auth/dal";
import { canAccessAdmin } from "@/lib/auth/roles";
import { AdminNav } from "@/components/admin/admin-nav";

export default function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <div className="flex w-full flex-1 flex-col gap-4 px-4 py-6 md:flex-row md:gap-6 md:py-8">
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
