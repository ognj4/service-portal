// Početna strana, samo za prijavljene. Pravu početnu (pretraga, pločice brendova) pravimo u fazi 2.
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/roles";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start gap-6 px-4 py-16">
        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          <Welcome />
        </Suspense>
      </main>
    </div>
  );
}

async function Welcome() {
  // Zaštita na serveru: bez prijave ovde se ne stiže (preusmerenje na /login).
  const user = await requireUser();
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Welcome, {user.firstName}</h1>
      <p className="max-w-xl text-muted-foreground">
        You are signed in as <strong>{user.username}</strong> ({ROLE_LABELS[user.role]}). Manuals,
        spare parts and exploded drawings will appear here as the portal grows.
      </p>
    </>
  );
}
