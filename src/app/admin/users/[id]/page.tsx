import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/dal";
import { ROLE_LABELS, allowedUserActions } from "@/lib/auth/roles";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/admin/status-badge";
import { UserActions } from "@/components/admin/user-actions";

export const metadata: Metadata = { title: "User · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function UserDetailPage(props: PageProps<"/admin/users/[id]">) {
  return (
    <div className="grid gap-6">
      <Link href="/admin/users" className="text-sm text-muted-foreground hover:underline">
        ← All users
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <UserDetail params={props.params} />
      </Suspense>
    </div>
  );
}

async function UserDetail({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const actor = await requireAdmin();
  const { id } = await params;

  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      companyName: true,
      role: true,
      status: true,
      mustChangePassword: true,
      createdAt: true,
      approvedAt: true,
      lastLoginAt: true,
      country: { select: { name: true } },
      approvedBy: { select: { username: true } },
    },
  });
  if (!user) notFound();

  const history = await db.auditLog.findMany({
    where: { entityType: "User", entityId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, action: true, createdAt: true, after: true, actor: { select: { username: true } } },
  });

  const details: [string, React.ReactNode][] = [
    ["Username", user.username],
    ["Email", user.email],
    ["Company", user.companyName],
    ["Country", user.country.name],
    ["Role", ROLE_LABELS[user.role]],
    ["Status", <StatusBadge key="status" status={user.status} />],
    ["Registered", dateTime.format(user.createdAt)],
    [
      "Approved",
      user.approvedAt
        ? `${dateTime.format(user.approvedAt)}${user.approvedBy ? ` by ${user.approvedBy.username}` : ""}`
        : "Not yet",
    ],
    ["Last sign in", user.lastLoginAt ? dateTime.format(user.lastLoginAt) : "Never"],
    ["Password", user.mustChangePassword ? "Temporary, must be changed at next sign in" : "Set by user"],
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {user.firstName} {user.lastName}
      </h1>

      <Card>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <UserActions userId={user.id} role={user.role} allowed={allowedUserActions(actor, user)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recorded activity.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {history.map((entry) => (
                <li key={entry.id} className="flex flex-wrap gap-x-2">
                  <span className="text-muted-foreground">{dateTime.format(entry.createdAt)}</span>
                  <span className="font-medium">{entry.action}</span>
                  {entry.after && <span className="text-muted-foreground">{JSON.stringify(entry.after)}</span>}
                  {entry.actor && <span>by {entry.actor.username}</span>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
