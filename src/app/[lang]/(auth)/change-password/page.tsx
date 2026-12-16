import { Suspense } from "react";
import { requireUser } from "@/lib/auth/dal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { getT } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Change password");

export default async function ChangePasswordPage() {
  const t = await getT();
  return (
    <Card className="w-full max-w-sm">
      <Suspense fallback={<CardHeader><CardTitle>{t("Change password")}</CardTitle></CardHeader>}>
        <ChangePassword />
      </Suspense>
    </Card>
  );
}

async function ChangePassword() {
  const user = await requireUser({ allowPasswordChange: true });
  const t = await getT();
  return (
    <>
      <CardHeader>
        <CardTitle>{t("Change password")}</CardTitle>
        <CardDescription>
          {user.mustChangePassword
            ? t("You signed in with a temporary password. Choose a new one to continue.")
            : t("Choose a new password. Other devices will be signed out.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChangePasswordForm />
      </CardContent>
    </>
  );
}
