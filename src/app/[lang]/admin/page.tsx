import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Admin");

export default async function AdminDashboardPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Dashboard")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <UserStats />
      </Suspense>
    </div>
  );
}

async function UserStats() {
  await requireAdmin();
  const t = await getT();
  const counts = await db.user.groupBy({ by: ["status"], _count: true });
  const count = (status: string) => counts.find((row) => row.status === status)?._count ?? 0;

  const tiles = [
    { status: "PENDING", label: "Waiting for approval" },
    { status: "ACTIVE", label: "Active users" },
    { status: "DEACTIVATED", label: "Deactivated" },
  ] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {tiles.map((tile) => (
        <Link key={tile.status} href={`/admin/users?status=${tile.status}`}>
          <Card className="transition-colors hover:bg-accent/50">
            <CardHeader>
              <CardDescription>{t(tile.label)}</CardDescription>
              <CardTitle className="text-3xl">{count(tile.status)}</CardTitle>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
