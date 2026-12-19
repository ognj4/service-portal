import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";
import { getT } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/i18n/server";

export const generateMetadata = () => pageMetadata("Register");

export default async function RegisterPage() {
  const t = await getT();
  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>{t("Create an account")}</CardTitle>
        <CardDescription>
          {t("An administrator reviews every new account. You can sign in after approval.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* The language list starts on the language the site is shown in now. */}
        <RegisterForm language={t.locale} />
      </CardContent>
    </Card>
  );
}
