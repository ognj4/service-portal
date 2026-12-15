"use client";
// Forma slajda na početnoj: naslov, tekst, oznaka, link, status i redosled. Slika se dodaje posebno (desno).
import { useActionState, useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import type { FormState } from "@/lib/auth/validation";

type State = FormState & { attempt?: number };
type Initial = { title: string; text: string | null; tag: string | null; linkUrl: string | null; status: string; sortOrder: number };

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
    title: initial?.title ?? "",
    text: initial?.text ?? "",
    tag: initial?.tag ?? "",
    linkUrl: initial?.linkUrl ?? "",
    status: initial?.status ?? "ACTIVE",
    sortOrder: String(initial?.sortOrder ?? 0),
  };
  const error = (field: string) =>
    errors[field] && <p className="text-sm text-destructive">{errors[field]!.join(" ")}</p>;

  return (
    <form action={action} key={state.attempt ?? 0} className="grid gap-6">
      <FormMessage message={state.message} success={state.success} />
      <Panel title="Slide">
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_8rem]">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-title`}>Title</Label>
            <Input id={`${id}-title`} name="title" defaultValue={values.title} required maxLength={120} placeholder="e.g. New robot mower QUIX 500" />
            {error("title")}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-tag`}>Tag</Label>
            <Input id={`${id}-tag`} name="tag" defaultValue={values.tag} maxLength={30} placeholder="NEW" />
            {error("tag")}
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-text`}>Text</Label>
          <textarea
            id={`${id}-text`}
            name="text"
            defaultValue={values.text}
            maxLength={300}
            rows={2}
            placeholder="One or two short sentences."
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
          />
          {error("text")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-link`}>Link (optional)</Label>
          <Input id={`${id}-link`} name="linkUrl" defaultValue={values.linkUrl} maxLength={1000} placeholder="/products/... or https://..." className="font-mono" />
          <p className="text-xs text-muted-foreground">
            Where a click on the slide leads. A portal address starts with /; outside links open in a new tab.
          </p>
          {error("linkUrl")}
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-status`}>Status</Label>
            <select id={`${id}-status`} name="status" defaultValue={values.status} className={selectClass}>
              <option value="ACTIVE">Active (shown on the home page)</option>
              <option value="ARCHIVED">Archived (hidden)</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-order`}>Order</Label>
            <Input id={`${id}-order`} name="sortOrder" type="number" min={0} max={9999} defaultValue={values.sortOrder} />
            <p className="text-xs text-muted-foreground">Lower numbers are shown first.</p>
            {error("sortOrder")}
          </div>
        </div>
      </Panel>
      <FormActions pending={pending} submitLabel={submitLabel} cancelHref="/admin/slides" />
    </form>
  );
}
