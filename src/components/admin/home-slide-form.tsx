"use client";
// Forma novosti: naslov, oznaka, kratak tekst (kartica na početnoj), pun tekst (post na blogu),
// link, status i redosled u kartici. Glavna slika i galerija se dodaju posebno (desno).
import { useActionState, useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import type { FormState } from "@/lib/auth/validation";
import { useT } from "@/lib/i18n/client";
import { TranslationFields } from "./translation-fields";
import { translationValues } from "@/lib/i18n/translation-fields";
import { HOME_SLIDE_BODY_MAX, HOME_SLIDE_TRANSLATED } from "@/lib/slides/slides";

type State = FormState & { attempt?: number };
type Initial = { title: string; text: string | null; tag: string | null; body: string | null; linkUrl: string | null; status: string; sortOrder: number; [translation: string]: unknown };

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm";

export function HomeSlideForm({
  action: serverAction,
  initial,
  submitLabel = "Save",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Initial;
  submitLabel?: string;
}) {
  const t = useT();
  const id = useId();
  const [state, action, pending] = useActionState(
    async (prev: State, formData: FormData): Promise<State> => ({
      ...(await serverAction(prev, formData)),
      attempt: (prev.attempt ?? 0) + 1,
    }),
    {},
  );
  const errors = state.errors ?? {};
  const values = state.values ?? {
    ...translationValues(HOME_SLIDE_TRANSLATED, initial),
    title: initial?.title ?? "",
    text: initial?.text ?? "",
    tag: initial?.tag ?? "",
    body: initial?.body ?? "",
    linkUrl: initial?.linkUrl ?? "",
    status: initial?.status ?? "ACTIVE",
    sortOrder: String(initial?.sortOrder ?? 0),
  };
  const error = (field: string) =>
    errors[field] && <p className="text-sm text-destructive">{errors[field]!.join(" ")}</p>;

  return (
    <form action={action} key={state.attempt ?? 0} className="grid gap-6">
      <FormMessage message={state.message} success={state.success} />
      <Panel title={t("Post")}>
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_8rem]">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-title`}>{t("Title")}</Label>
            <Input id={`${id}-title`} name="title" defaultValue={values.title} required maxLength={120} placeholder={t("e.g. New robot mower QUIX 500")} />
            {error("title")}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-tag`}>{t("Tag")}</Label>
            <Input id={`${id}-tag`} name="tag" defaultValue={values.tag} maxLength={30} placeholder={t("NEW, Service, Sale")} />
            {error("tag")}
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-text`}>{t("Text")}</Label>
          <textarea
            id={`${id}-text`}
            name="text"
            defaultValue={values.text}
            maxLength={300}
            rows={2}
            placeholder={t("One or two short sentences.")}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
          />
          {error("text")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-body`}>{t("Full text (optional)")}</Label>
          <textarea
            id={`${id}-body`}
            name="body"
            defaultValue={values.body}
            maxLength={HOME_SLIDE_BODY_MAX}
            rows={8}
            placeholder={t("All the details. Shown on the news page that opens with a click in the home page card.")}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
          />
          <p className="text-xs text-muted-foreground">{t("An empty line starts a new paragraph.")}</p>
          {error("body")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-link`}>{t("Link (optional)")}</Label>
          <Input id={`${id}-link`} name="linkUrl" defaultValue={values.linkUrl} maxLength={1000} placeholder={t("/products/... or https://...")} className="font-mono" />
          <p className="text-xs text-muted-foreground">
            {t("Shown as a button on the news page. A portal address starts with /; outside links open in a new tab.")}
          </p>
          {error("linkUrl")}
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-status`}>{t("Status")}</Label>
            <select id={`${id}-status`} name="status" defaultValue={values.status} className={selectClass}>
              <option value="ACTIVE">{t("Active (home page card and news page)")}</option>
              <option value="ARCHIVED">{t("Archived (hidden)")}</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-order`}>{t("Order")}</Label>
            <Input id={`${id}-order`} name="sortOrder" type="number" min={0} max={9999} defaultValue={values.sortOrder} />
            <p className="text-xs text-muted-foreground">{t("Order in the home page card. Lower numbers are shown first.")}</p>
            {error("sortOrder")}
          </div>
        </div>
      </Panel>
      <TranslationFields
        fields={[
          { name: "title", label: "Title", maxLength: 120 },
          { name: "text", label: "Text", rows: 2, maxLength: 300 },
          { name: "tag", label: "Tag", maxLength: 30 },
          { name: "body", label: "Full text", rows: 6, maxLength: HOME_SLIDE_BODY_MAX },
        ]}
        values={values}
        errors={errors}
      />

      <FormActions pending={pending} submitLabel={submitLabel} cancelHref="/admin/slides" />
    </form>
  );
}
