"use client";
// "Feedback" link in the header: remembers the page the user is sending from.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { stripLocalePrefix } from "@/lib/i18n/config";

/** URL of the feedback form, with the page the user comes from (the side menu uses it too). */
export function useFeedbackHref(): string {
  // On the server the path includes the language (/sr/...), in the browser it doesn't; without it they are the same.
  const pathname = stripLocalePrefix(usePathname());
  const search = useSearchParams().toString();
  const from = pathname === "/feedback" ? null : search ? `${pathname}?${search}` : pathname;
  return from ? `/feedback?from=${encodeURIComponent(from)}` : "/feedback";
}

export function FeedbackLink() {
  const t = useT();
  const href = useFeedbackHref();
  return (
    <Button variant="ghost" size="sm" className="text-stone-200 hover:bg-white/10 hover:text-white" asChild>
      <Link href={href} prefetch={false}>
        <MessageSquare className="size-4" aria-hidden />
        <span className="sr-only 2xl:not-sr-only">{t("Feedback")}</span>
      </Link>
    </Button>
  );
}
