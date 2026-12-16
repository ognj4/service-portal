"use client";
// Link "Feedback" u zaglavlju: pamti stranicu sa koje korisnik šalje poruku.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { stripLocalePrefix } from "@/lib/i18n/config";

export function FeedbackLink() {
  const t = useT();
  // Na serveru adresa ima i jezik (/sr/...), u browseru nema; bez jezika su iste.
  const pathname = stripLocalePrefix(usePathname());
  const search = useSearchParams().toString();
  const from = pathname === "/feedback" ? null : search ? `${pathname}?${search}` : pathname;
  const href = from ? `/feedback?from=${encodeURIComponent(from)}` : "/feedback";
  return (
    <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
      <Link href={href} prefetch={false}>
        <MessageSquare className="size-4" aria-hidden />
        <span className="hidden md:inline">{t("Feedback")}</span>
      </Link>
    </Button>
  );
}
