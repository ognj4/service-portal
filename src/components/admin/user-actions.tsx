"use client";
// Dugmad za akcije nad korisnikom. Vidi se samo ono što je dozvoljeno,
// ali server svejedno ponovo proverava svaku akciju (src/app/admin/users/actions.ts).
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { useState, useTransition } from "react";
import {
  approveUser,
  changeRole,
  deactivateUser,
  reactivateUser,
  resetPassword,
  type AdminActionState,
} from "@/app/[lang]/admin/users/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/auth/form-field";
import type { Role } from "@/generated/prisma/enums";

type Allowed = {
  approve: boolean;
  deactivate: boolean;
  reactivate: boolean;
  resetPassword: boolean;
  changeRole: boolean;
};

const ROLE_OPTIONS: { value: Role; label: MessageKey }[] = [
  { value: "USER", label: "Registered user" },
  { value: "ADMIN", label: "Admin" },
  { value: "SUPER_ADMIN", label: "Super Admin" },
];

export function UserActions({ userId, role, allowed }: { userId: string; role: Role; allowed: Allowed }) {
  const t = useT();
  const [state, setState] = useState<AdminActionState>({});
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<"deactivate" | "reset" | null>(null);
  const [newRole, setNewRole] = useState<Role>(role);

  function run(action: () => Promise<AdminActionState>) {
    setConfirming(null);
    startTransition(async () => setState(await action()));
  }

  const nothingAllowed = !Object.values(allowed).some(Boolean);
  if (nothingAllowed) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("You cannot change this account. Admins manage registered users; only a Super Admin manages admins.")}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <FormMessage message={state.error ?? state.success} success={!state.error} />
      {state.temporaryPassword && (
        <p className="rounded-md border bg-muted p-3 font-mono text-lg tracking-wider" data-testid="temporary-password">
          {state.temporaryPassword}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {allowed.approve && (
          <Button disabled={pending} onClick={() => run(() => approveUser(userId))}>
            {t("Approve")}
          </Button>
        )}
        {allowed.reactivate && (
          <Button disabled={pending} onClick={() => run(() => reactivateUser(userId))}>
            {t("Reactivate")}
          </Button>
        )}
        {allowed.resetPassword &&
          (confirming === "reset" ? (
            <Button variant="secondary" disabled={pending} onClick={() => run(() => resetPassword(userId))}>
              {t("Confirm password reset")}
            </Button>
          ) : (
            <Button variant="outline" disabled={pending} onClick={() => setConfirming("reset")}>
              {t("Reset password")}
            </Button>
          ))}
        {allowed.deactivate &&
          (confirming === "deactivate" ? (
            <Button variant="destructive" disabled={pending} onClick={() => run(() => deactivateUser(userId))}>
              {t("Confirm deactivation")}
            </Button>
          ) : (
            <Button variant="outline" disabled={pending} onClick={() => setConfirming("deactivate")}>
              {allowed.approve ? t("Reject") : t("Deactivate")}
            </Button>
          ))}
      </div>

      {allowed.changeRole && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-2">
            <Label htmlFor="role">{t("Role")}</Label>
            <select
              id="role"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as Role)}
              className="h-9 rounded-md border border-input bg-card px-3 text-sm shadow-xs"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            disabled={pending || newRole === role}
            onClick={() => run(() => changeRole(userId, newRole))}
          >
            {t("Save role")}
          </Button>
        </div>
      )}
    </div>
  );
}
