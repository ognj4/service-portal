// Profile of the signed-in user: account details, notification emails and password change.
// The profile is reached through the circle with initials in the header.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Button } from "@/components/ui/button";
import { setEmailNotifications } from "@/app/[lang]/notifications/actions";
import { requireUser } from "@/lib/auth/dal";
import { initials } from "@/lib/auth/initials";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import { getT, pageMetadata } from "@/lib/i18n/server";
import { countryName } from "@/lib/i18n/config";

export const generateMetadata = () => pageMetadata("Profile");

export default async function ProfilePage() {
  const t = await getT();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-3xl content-start gap-6 px-4 py-8">
        <Breadcrumbs items={[{ label: t("Home"), href: "/" }, { label: t("Profile") }]} />
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
          <Profile />
        </Suspense>
      </main>
    </div>
  );
}

async function Profile() {
  const [current, t] = await Promise.all([requireUser(), getT()]);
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
      country: { select: { code: true, name: true } },
    },
  });
  const details: [string, string][] = [
    [t("Username"), user.username],
    [t("Email"), user.email],
    // Company and country only when the account has them (both are optional now).
    ...(user.companyName ? [[t("Company"), user.companyName] as [string, string]] : []),
    ...(user.country ? [[t("Country"), countryName(user.country.code, user.country.name, t.locale)] as [string, string]] : []),
    [t("Role"), t(ROLE_LABELS[user.role])],
    [t("Member since"), t.date(user.createdAt, { day: "numeric", month: "long", year: "numeric" })],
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
          <p className="text-sm text-muted-foreground">{t(ROLE_LABELS[user.role])}</p>
        </div>
      </section>

      <section aria-labelledby="account-title" className="grid gap-3 rounded-xl border p-5 shadow-sm">
        <h2 id="account-title" className="font-semibold">
          {t("Account")}
        </h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">{t("To change these details, contact an administrator.")}</p>
      </section>

      <section aria-labelledby="emails-title" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-5 shadow-sm">
        <div className="grid gap-1">
          <h2 id="emails-title" className="font-semibold">
            {t("Email notifications")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {user.emailNotifications
              ? t("New notifications are also sent to {email}.", { email: user.email })
              : t("You only see notifications in the portal.")}
          </p>
        </div>
        <form action={setEmailNotifications.bind(null, !user.emailNotifications)}>
          <Button type="submit" variant="outline" size="sm">
            {user.emailNotifications ? t("Turn off emails") : t("Turn on emails")}
          </Button>
        </form>
      </section>

      <section aria-labelledby="password-title" className="grid gap-4 rounded-xl border p-5 shadow-sm">
        <div className="grid gap-1">
          <h2 id="password-title" className="font-semibold">
            {t("Change password")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("Other devices will be signed out.")}</p>
        </div>
        <div className="max-w-sm">
          <ChangePasswordForm />
        </div>
      </section>
    </>
  );
}
