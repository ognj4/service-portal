"use client";
// Dugme za slanje forme koje prvo pita "Da li ste sigurni?".
import { Button } from "@/components/ui/button";

export function ConfirmButton({
  confirmText,
  ...props
}: React.ComponentProps<typeof Button> & { confirmText: string }) {
  return (
    <Button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault();
      }}
    />
  );
}
