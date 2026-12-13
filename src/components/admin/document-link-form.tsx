"use client";
// Vezivanje dokumenta za uređaj: ceo uređaj (sve revizije) ili jedna revizija.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { LinkState } from "@/app/admin/documents/actions";
import { inputClass } from "./document-form";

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
  const [state, action, pending] = useActionState(serverAction, {});
  return (
    <form action={action} className="grid max-w-2xl gap-2">
      <label htmlFor="target" className="text-sm font-medium">
        Link to a device
      </label>
      <div className="flex gap-2">
        <select id="target" name="target" required defaultValue="" className={`h-9 ${inputClass}`}>
          <option value="" disabled>
            Select a device or one of its revisions
          </option>
          {products.map((product) => (
            <optgroup key={product.productId} label={product.label}>
              <option value={product.productId}>{product.label} · all revisions</option>
              {product.revisions.map((revision) => (
                <option key={revision.id} value={`${product.productId}:${revision.id}`}>
                  {product.label} · revision {revision.label} only
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm text-green-700">
          {state.success}
        </p>
      )}
    </form>
  );
}
