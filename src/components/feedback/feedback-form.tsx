"use client";
import { useActionState } from "react";
import Link from "next/link";
import { sendFeedback } from "@/app/[lang]/feedback/actions";
import { FormMessage } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FEEDBACK_KINDS, FEEDBACK_KIND_LABELS, FEEDBACK_MAX_LENGTH } from "@/lib/feedback/validation";
import { useT } from "@/lib/i18n/client";

export function FeedbackForm({ page }: { page: string | null }) {
  const t = useT();
  const [state, action, pending] = useActionState(sendFeedback, {});
  const errors = state.errors ?? {};

  if (state.ok) {
    return (
      <div className="grid gap-4">
        <FormMessage message={state.message} success />
        <div className="flex gap-2">
          {page && (
            <Button variant="outline" asChild>
              <Link href={page}>{t("Back to the page")}</Link>
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href="/">{t("Home")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <FormMessage message={state.message} />
      {page && <input type="hidden" name="page" value={page} />}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t("What is it about?")}</legend>
        {FEEDBACK_KINDS.map((kind, index) => (
          <label key={kind} className="flex items-center gap-2 text-sm">
            <input type="radio" name="kind" value={kind} defaultChecked={index === 0} required />
            {t(FEEDBACK_KIND_LABELS[kind])}
          </label>
        ))}
        {errors.kind && <p className="text-sm text-destructive">{errors.kind.map((error) => t.raw(error)).join(" ")}</p>}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="message">{t("Message")}</Label>
        <textarea
          id="message"
          name="message"
          rows={6}
          required
          minLength={5}
          maxLength={FEEDBACK_MAX_LENGTH}
          placeholder={t("What happened, what did you expect, which product or part…")}
          aria-invalid={errors.message ? true : undefined}
          className="rounded-md border bg-card px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {errors.message && <p className="text-sm text-destructive">{errors.message.map((error) => t.raw(error)).join(" ")}</p>}
      </div>
      {page && <p className="text-xs text-muted-foreground">{t("Sent from: {page}", { page })}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? t("Sending…") : t("Send feedback")}
      </Button>
    </form>
  );
}
