import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/dal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/components/auth/change-password-form";

export const metadata: Metadata = { title: "Change password · Service Portal" };

export default function ChangePasswordPage() {
  return (
    <Card className="w-full max-w-sm">
      <Suspense fallback={<CardHeader><CardTitle>Change password</CardTitle></CardHeader>}>
        <ChangePassword />
      </Suspense>
    </Card>
  );
}

async function ChangePassword() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>
          {user.mustChangePassword
            ? "You signed in with a temporary password. Choose a new one to continue."
            : "Choose a new password. Other devices will be signed out."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChangePasswordForm />
      </CardContent>
    </>
  );
}
