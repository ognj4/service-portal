"use client";
// Dugme za brisanje sa potvrdom ("Da li ste sigurni?"). Server ipak sam proverava
// da li sme da se obriše (npr. nema podkategorija) i vraća grešku ako ne sme.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";

export function DeleteButton({
  action: serverAction,
  confirmText,
  disabled,
}: {
  action: (prev: { error?: string }) => Promise<{ error?: string }>;
  confirmText: string;
  disabled?: boolean;
}) {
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
          {pending ? "Deleting…" : "Delete"}
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
