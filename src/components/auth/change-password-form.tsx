"use client";
import { useActionState } from "react";
import { changePassword } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/validation";
import { FormField, FormMessage } from "./form-field";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {});
  const errors = state.errors ?? {};

  return (
    <form action={action} className="grid gap-4">
      <FormMessage message={state.message} success={state.success} />
      <FormField
        name="currentPassword"
        label="Current password"
        type="password"
        autoComplete="current-password"
        errors={errors.currentPassword}
        required
      />
      <FormField
        name="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        errors={errors.newPassword}
        required
      />
      <FormField
        name="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        errors={errors.confirmPassword}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
