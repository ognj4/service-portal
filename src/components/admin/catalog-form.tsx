"use client";
// Jedna forma za brend i za kategoriju: naziv, adresa (slug), opis, redosled,
// a za kategoriju još i roditelj. Server Action dobija preko props-a.
import { useActionState } from "react";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/auth/form-field";
import { FormActions } from "./form-actions";
import { Panel } from "./form-layout";
import type { FormState } from "@/lib/auth/validation";

type Values = {
  id?: string;
  name?: string;
  slug?: string;
  description?: string | null;
  sortOrder?: number;
  parentId?: string | null;
  brandId?: string | null;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function CatalogForm({
  action: serverAction,
  initial = {},
  cancelHref,
  slugPrefix,
  parentOptions,
  brandOptions,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: Values;
  cancelHref: string;
  /** Kako adresa izgleda, npr. "/brands/". Samo kao pomoć adminu. */
  slugPrefix: string;
  /** Samo za kategoriju: moguće nadređene kategorije (bez nje same i njenih potomaka). */
  parentOptions?: { id: string; label: string }[];
  /** Samo za kategoriju na vrhu: izbor brenda. Podkategorija uzima brend od roditelja. */
  brandOptions?: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(serverAction, {});
  const errors = state.errors ?? {};
  // Posle greške prikazujemo ono što je admin uneo, a ne početne vrednosti.
  const values = state.values ?? {
    name: initial.name ?? "",
    slug: initial.slug ?? "",
    description: initial.description ?? "",
    sortOrder: String(initial.sortOrder ?? 0),
    parentId: initial.parentId ?? "",
    brandId: initial.brandId ?? "",
  };

  return (
    <form action={action} className="grid gap-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMessage message={state.message} />

      <Panel title="Details">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormField
            name="name"
            label="Name"
            defaultValue={values.name}
            errors={errors.name}
            required
            autoFocus={!initial.id}
          />
          <div className="grid gap-2">
            <FormField
              name="slug"
              label="Web address (slug)"
              defaultValue={values.slug}
              errors={errors.slug}
              autoCapitalize="none"
              placeholder="Leave empty to create it from the name"
            />
            <p className="text-xs text-muted-foreground">
              Shown in the link, e.g. {slugPrefix}
              <span className="font-mono">cordless-drills</span>. Changing it later breaks saved links.
            </p>
          </div>

          {brandOptions && (
            <div className="grid content-start gap-2">
              <Label htmlFor="brandId">Brand</Label>
              <select
                id="brandId"
                name="brandId"
                defaultValue={values.brandId ?? ""}
                aria-invalid={errors.brandId ? true : undefined}
                className={selectClass}
              >
                <option value="">Select a brand</option>
                {brandOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {parentOptions && (
                <p className="text-xs text-muted-foreground">
                  Used for top-level categories. A subcategory always belongs to the brand of its parent.
                </p>
              )}
              {errors.brandId && <p className="text-sm text-destructive">{errors.brandId.join(" ")}</p>}
            </div>
          )}

          {parentOptions && (
            <div className="grid content-start gap-2">
              <Label htmlFor="parentId">Parent category</Label>
              <select
                id="parentId"
                name="parentId"
                defaultValue={values.parentId ?? ""}
                aria-invalid={errors.parentId ? true : undefined}
                className={selectClass}
              >
                <option value="">None (top level, e.g. Power tools)</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {errors.parentId && <p className="text-sm text-destructive">{errors.parentId.join(" ")}</p>}
            </div>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={values.description ?? ""}
            aria-invalid={errors.description ? true : undefined}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          />
          {errors.description && <p className="text-sm text-destructive">{errors.description.join(" ")}</p>}
        </div>

        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <FormField
            name="sortOrder"
            label="Sort order"
            type="number"
            min={0}
            step={1}
            defaultValue={values.sortOrder}
            errors={errors.sortOrder}
            className="w-32"
          />
          <p className="pb-2 text-xs text-muted-foreground">Lower numbers are shown first. Equal numbers sort by name.</p>
        </div>
      </Panel>

      <FormActions pending={pending} cancelHref={cancelHref} />
    </form>
  );
}
