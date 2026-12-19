"use client";
// Hand-written notification form: title, text and audience (technicians, or employees and technicians; admins also everyone).
import { useActionState } from "react";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { AUDIENCE_LABELS } from "@/lib/notifications/content";
import type { FormState } from "@/lib/auth/validation";
import type { NotificationAudience } from "@/generated/prisma/enums";
import { useT } from "@/lib/i18n/client";
import { inputClass } from "./document-form";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";

export function MessageForm({
  action,
  audiences,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** Audiences this user may choose (sendableAudiences). */
  audiences: NotificationAudience[];
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, {});
  const errors = state.errors ?? {};
  const values = state.values ?? { title: "", message: "", audience: audiences.includes("TECHNICIANS") ? "TECHNICIANS" : (audiences[0] ?? "") };

  return (
    <form action={formAction} className="grid gap-6">
      <FormMessage message={state.message} success={state.success} />
      <Panel title={t("Notification")}>
        <FormField name="title" label={t("Title")} defaultValue={values.title} errors={errors.title} required maxLength={200} autoFocus />
        <div className="grid gap-2">
          <Label htmlFor="message">{t("Message")}</Label>
          <textarea
            id="message"
            name="message"
            rows={8}
            required
            maxLength={5000}
            defaultValue={values.message}
            aria-invalid={errors.message ? true : undefined}
            className={`py-2 ${inputClass}`}
          />
          {errors.message && <p className="text-sm text-destructive">{errors.message.map((e) => t.raw(e)).join(" ")}</p>}
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("Who gets it")}</legend>
          {audiences.map((audience) => (
            <label key={audience} className="flex items-center gap-2 text-sm">
              <input type="radio" name="audience" value={audience} defaultChecked={values.audience === audience} required />
              {t(AUDIENCE_LABELS[audience])}
            </label>
          ))}
          {errors.audience && <p className="text-sm text-destructive">{errors.audience.map((e) => t.raw(e)).join(" ")}</p>}
        </fieldset>
      </Panel>
      <FormActions pending={pending} submitLabel={t("Send notification")} pendingLabel={t("Sending…")} cancelHref="/admin/notifications" />
    </form>
  );
}
