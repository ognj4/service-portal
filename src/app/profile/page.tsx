// Profil prijavljenog korisnika: podaci o nalogu, mejlovi sa obaveštenjima i promena lozinke.
// Do profila se stiže preko kruga sa inicijalima u zaglavlju.
import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Button } from "@/components/ui/button";
import { setEmailNotifications } from "@/app/notifications/actions";
import { requireUser } from "@/lib/auth/dal";
import { initials } from "@/lib/auth/initials";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Profile · Service Portal" };

export default function ProfilePage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-3xl content-start gap-6 px-4 py-8">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Profile" }]} />
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <Profile />
        </Suspense>
      </main>
    </div>
  );
}

async function Profile() {
  const current = await requireUser();
  const user = await db.user.findUniqueOrThrow({
    where: { id: current.id },
    select: {
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      companyName: true,
      role: true,
      emailNotifications: true,
      createdAt: true,
      country: { select: { name: true } },
    },
  });
  const details: [string, string][] = [
    ["Username", user.username],
    ["Email", user.email],
    ["Company", user.companyName],
    ["Country", user.country.name],
    ["Role", ROLE_LABELS[user.role]],
    ["Member since", user.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })],
  ];

  return (
    <>
      <section className="flex items-center gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground">
          {initials(user.firstName, user.lastName)}
        </span>
        <div className="grid">
          <h1 className="text-2xl font-semibold tracking-tight">
            {user.firstName} {user.lastName}
          </h1>
          <p className="text-sm text-muted-foreground">{ROLE_LABELS[user.role]}</p>
        </div>
      </section>

      <section aria-labelledby="account-title" className="grid gap-3 rounded-xl border p-5 shadow-sm">
        <h2 id="account-title" className="font-semibold">
          Account
        </h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">To change these details, contact an administrator.</p>
      </section>

      <section aria-labelledby="emails-title" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-5 shadow-sm">
        <div className="grid gap-1">
          <h2 id="emails-title" className="font-semibold">
            Email notifications
          </h2>
          <p className="text-sm text-muted-foreground">
            {user.emailNotifications
              ? `New notifications are also sent to ${user.email}.`
              : "You only see notifications in the portal."}
          </p>
        </div>
        <form action={setEmailNotifications.bind(null, !user.emailNotifications)}>
          <Button type="submit" variant="outline" size="sm">
            {user.emailNotifications ? "Turn off emails" : "Turn on emails"}
          </Button>
        </form>
      </section>

      <section aria-labelledby="password-title" className="grid gap-4 rounded-xl border p-5 shadow-sm">
        <div className="grid gap-1">
          <h2 id="password-title" className="font-semibold">
            Change password
          </h2>
          <p className="text-sm text-muted-foreground">Other devices will be signed out.</p>
        </div>
        <div className="max-w-sm">
          <ChangePasswordForm />
        </div>
      </section>
    </>
  );
}
