// New hand-written notification: a technician tells other technicians (or employees and technicians)
// something they should know, e.g. "The engine keeps failing on the tractor". Goes out right away, in the portal and by email.
import { Suspense } from "react";
import Link from "next/link";
import { requireContributor } from "@/lib/auth/dal";
import { sendableAudiences } from "@/lib/auth/roles";
import { MessageForm } from "@/components/admin/message-form";
import { createMessage } from "../actions";
import { getT, pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("New notification", "Admin");

export default async function NewNotificationPage() {
  const t = await getT();
  return (
    <div className="grid gap-6">
      <Link href="/admin/notifications" className="text-sm text-muted-foreground hover:underline">
        {t("← All notifications")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("New notification")}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t("Loading…")}</p>}>
        <NewNotification />
      </Suspense>
    </div>
  );
}

async function NewNotification() {
  const t = await getT();
  const user = await requireContributor();
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {t("It is sent right away: it shows in the portal and goes by email. Users (customers) never see it unless it is for everyone.")}
      </p>
      <MessageForm action={createMessage} audiences={sendableAudiences(user.role)} />
    </>
  );
}
