"use client";
// Kopiranje revizije: nova revizija sa istim specifikacijama i slikama, samo drugi naziv.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/auth/validation";

export function CopyRevisionForm({
  action: serverAction,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useActionState(serverAction, {});
  const error = state.errors?.label?.join(" ") ?? state.message;
  return (
    <form action={action} className="grid gap-2">
      <label htmlFor="copy-label" className="text-sm font-medium">
        Label of the new revision
      </label>
      <div className="flex gap-2">
        <Input
          id="copy-label"
          name="label"
          defaultValue={state.values?.label}
          placeholder="e.g. 2024+"
          className="max-w-48"
          required
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Copying…" : "Copy revision"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
