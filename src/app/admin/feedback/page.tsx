// Povratne informacije korisnika: nove na vrhu, admin ih označava kao rešene.
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { FEEDBACK_KIND_LABELS } from "@/lib/feedback/validation";
import { cn } from "@/lib/utils";
import { setFeedbackDone } from "@/app/feedback/actions";

export const metadata: Metadata = { title: "Feedback · Admin · Service Portal" };

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default function AdminFeedbackPage({ searchParams }: PageProps<"/admin/feedback">) {
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <FeedbackList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function FeedbackList({ searchParams }: Pick<PageProps<"/admin/feedback">, "searchParams">) {
  await requireAdmin();
  const { show } = await searchParams;
  const all = show === "all";
  const [items, open] = await Promise.all([
    db.feedback.findMany({
      where: all ? {} : { status: "NEW" },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        kind: true,
        message: true,
        pageUrl: true,
        status: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, companyName: true, email: true } },
      },
    }),
    db.feedback.count({ where: { status: "NEW" } }),
  ]);

  return (
    <>
      <div className="flex gap-2">
        <Button variant={all ? "outline" : "default"} size="sm" asChild>
          <Link href="/admin/feedback">Open ({open})</Link>
        </Button>
        <Button variant={all ? "default" : "outline"} size="sm" asChild>
          <Link href="/admin/feedback?show=all">All</Link>
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">
          {all ? "No feedback yet." : "No open feedback."}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {items.map((item) => {
            const done = item.status === "DONE";
            return (
              <li key={item.id} className={cn("grid gap-2 px-4 py-3", done && "opacity-60")}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                    {FEEDBACK_KIND_LABELS[item.kind]}
                  </span>
                  <span className="text-sm font-medium">
                    {item.user.firstName} {item.user.lastName}
                  </span>
                  <span className="text-sm text-muted-foreground">{item.user.companyName}</span>
                  <a href={`mailto:${item.user.email}`} className="text-sm text-muted-foreground hover:underline">
                    {item.user.email}
                  </a>
                  <span className="text-xs text-muted-foreground">{dateTime.format(item.createdAt)}</span>
                </div>
                <p className="text-sm whitespace-pre-wrap">{item.message}</p>
                <div className="flex flex-wrap items-center gap-3">
                  {item.pageUrl && (
                    <Link href={item.pageUrl} className="text-xs text-muted-foreground hover:underline">
                      Page: {item.pageUrl}
                    </Link>
                  )}
                  <form action={setFeedbackDone.bind(null, item.id, !done)} className="ml-auto">
                    <Button type="submit" variant="outline" size="sm">
                      {done ? "Reopen" : "Mark as done"}
                    </Button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
