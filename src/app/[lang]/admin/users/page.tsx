import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge, STATUS_LABELS } from "@/components/admin/status-badge";
import type { Prisma } from "@/generated/prisma/client";
import type { UserStatus } from "@/generated/prisma/enums";
import { listHref, pageCountOf, readListParams, type SortOption } from "@/lib/admin/list";
import { HiddenFields, ListPagination, SortSelect } from "@/components/admin/list-controls";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { textContains, cleanSearchText } from "@/lib/search-text";
import { Search } from "lucide-react";

export const generateMetadata = () => pageMetadata("Users", "Admin");

const STATUSES: UserStatus[] = ["PENDING", "ACTIVE", "DEACTIVATED"];
const SORTS: SortOption<Prisma.UserOrderByWithRelationInput[]>[] = [
  // Pending first, then newest: the admin sees right away who needs approval.
  { value: "pending", label: "Pending first", orderBy: [{ status: "asc" }, { createdAt: "desc" }] },
  { value: "newest", label: "Newest registered", orderBy: [{ createdAt: "desc" }] },
  { value: "oldest", label: "Oldest registered", orderBy: [{ createdAt: "asc" }] },
  { value: "login", label: "Last sign in", orderBy: [{ lastLoginAt: { sort: "desc", nulls: "last" } }] },
  { value: "name", label: "Name A–Z", orderBy: [{ lastName: "asc" }, { firstName: "asc" }] },
  { value: "company", label: "Company A–Z", orderBy: [{ companyName: "asc" }] },
];

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function UsersPage(props: PageProps<"/[lang]/admin/users">) {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Users")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <UserList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function UserList({ searchParams }: { searchParams: PageProps<"/[lang]/admin/users">["searchParams"] }) {
  const t = await getT();
  await requireAdmin();
  const params = await searchParams;
  const status = STATUSES.find((value) => value === first(params.status));
  const q = cleanSearchText(params.q);
  const { page, pageSize, sort, skip, query } = readListParams((key) => first(params[key]), SORTS);

  const where: Prisma.UserWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { username: textContains(q) },
            { email: textContains(q) },
            { firstName: textContains(q) },
            { lastName: textContains(q) },
            { companyName: textContains(q) },
          ],
        }
      : {}),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [...sort.orderBy, { id: "asc" }],
      skip,
      take: pageSize,
      select: {
        id: true,
        username: true,
        firstName: true,
        lastName: true,
        companyName: true,
        role: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        country: { select: { code: true } },
      },
    }),
  ]);
  const pageCount = pageCountOf(total, pageSize);

  const current = { status, q: q || undefined, ...query };
  const href = (changes: Record<string, string | number | undefined>) => listHref("/admin/users", current, changes);
  const filterHref = (value?: UserStatus) => href({ status: value });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={status ? "ghost" : "secondary"} size="sm" asChild>
          <Link href={filterHref()}>{t("All")}</Link>
        </Button>
        {STATUSES.map((value) => (
          <Button key={value} variant={status === value ? "secondary" : "ghost"} size="sm" asChild>
            <Link href={filterHref(value)}>{t(STATUS_LABELS[value])}</Link>
          </Button>
        ))}
        <form className="ml-auto flex gap-2" action="/admin/users">
          <HiddenFields values={current} omit={["q"]} />
          <Input name="q" defaultValue={q} placeholder={t("Search name, company, email")} className="w-64" />
          <Button type="submit" variant="outline">
            <Search aria-hidden />
            {t("Search")}
          </Button>
        </form>
      </div>
      <div className="flex justify-end">
        <SortSelect action="/admin/users" value={sort.value} options={SORTS} hidden={current} />
      </div>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">{t("Name")}</th>
              <th className="px-3 py-2 font-medium">{t("Username")}</th>
              <th className="px-3 py-2 font-medium">{t("Company")}</th>
              <th className="px-3 py-2 font-medium">{t("Country")}</th>
              <th className="px-3 py-2 font-medium">{t("Role")}</th>
              <th className="px-3 py-2 font-medium">{t("Status")}</th>
              <th className="px-3 py-2 font-medium">{t("Registered")}</th>
              <th className="px-3 py-2 font-medium">{t("Last sign in")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t hover:bg-muted/30">
                <td className="px-3 py-2">
                  <Link href={`/admin/users/${user.id}`} className="font-medium underline-offset-4 hover:underline">
                    {user.firstName} {user.lastName}
                  </Link>
                </td>
                <td className="px-3 py-2">{user.username}</td>
                <td className="px-3 py-2">{user.companyName ?? "—"}</td>
                <td className="px-3 py-2">{user.country?.code ?? "—"}</td>
                <td className="px-3 py-2">{t(ROLE_LABELS[user.role])}</td>
                <td className="px-3 py-2">
                  <StatusBadge status={user.status} />
                </td>
                <td className="px-3 py-2">{t.date(user.createdAt)}</td>
                <td className="px-3 py-2">{user.lastLoginAt ? t.date(user.lastLoginAt) : t("Never")}</td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                  {t("No users found.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ListPagination page={page} pageCount={pageCount} pageSize={pageSize} total={total} href={href} />
    </div>
  );
}
