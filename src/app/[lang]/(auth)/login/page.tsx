import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/components/auth/login-form";
import { getT } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Sign in");

export default async function LoginPage() {
  const t = await getT();
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t("Sign in")}</CardTitle>
        <CardDescription>{t("Use the username and password you registered with.")}</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
      </CardContent>
    </Card>
  );
}
