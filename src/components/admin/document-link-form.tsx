"use client";
// Links a document to a device: the whole device (all revisions) or one revision.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { LinkState } from "@/app/[lang]/admin/documents/actions";
import { inputClass } from "./document-form";
import { useT } from "@/lib/i18n/client";

export type LinkOption = {
  productId: string;
  label: string;
  revisions: { id: string; label: string }[];
};

export function DocumentLinkForm({
  action: serverAction,
  products,
}: {
  action: (prev: LinkState, formData: FormData) => Promise<LinkState>;
  products: LinkOption[];
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  return (
    <form action={action} className="grid max-w-2xl gap-2">
      <label htmlFor="target" className="text-sm font-medium">
        {t("Link to a device")}
      </label>
      <div className="flex gap-2">
        <select id="target" name="target" required defaultValue="" className={`h-9 ${inputClass}`}>
          <option value="" disabled>
            {t("Select a device or one of its revisions")}
          </option>
          {products.map((product) => (
            <optgroup key={product.productId} label={product.label}>
              <option value={product.productId}>{product.label} · {t("all revisions")}</option>
              {product.revisions.map((revision) => (
                <option key={revision.id} value={`${product.productId}:${revision.id}`}>
                  {product.label} · {t("revision {label} only", { label: revision.label })}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Button type="submit" disabled={pending}>
          {pending ? t("Adding…") : t("Add")}
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {t.raw(state.error)}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm text-green-700">
          {t.raw(state.success)}
        </p>
      )}
    </form>
  );
}
