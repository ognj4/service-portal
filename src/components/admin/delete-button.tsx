"use client";
// Delete button with a confirmation ("Are you sure?"). The server still checks
// whether it may be deleted (e.g. no subcategories) and returns an error if not.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function DeleteButton({
  action: serverAction,
  confirmText,
  disabled,
}: {
  action: (prev: { error?: string }) => Promise<{ error?: string }>;
  confirmText: string;
  disabled?: boolean;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(serverAction, {});
  return (
    <form action={action} className="grid gap-2">
      <div>
        <Button
          type="submit"
          variant="destructive"
          disabled={disabled || pending}
          onClick={(event) => {
            if (!window.confirm(confirmText)) event.preventDefault();
          }}
        >
          {pending ? t("Deleting…") : t("Delete")}
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {t.raw(state.error)}
        </p>
      )}
    </form>
  );
}
