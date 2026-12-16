"use client";
// useActionState šalje formu Server Action-u i čuva ono što vrati (greške, poruku).
// `pending` je true dok server radi, pa dugme ne može da se pritisne dva puta.
import { useActionState } from "react";
import Link from "next/link";
import { login } from "@/app/[lang]/(auth)/actions";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { FormField, FormMessage } from "./form-field";

export function LoginForm() {
  const t = useT();
  const [state, action, pending] = useActionState(login, {});

  return (
    <form action={action} className="grid gap-4">
      <FormMessage message={state.message} />
      <FormField
        name="username"
        label={t("Username")}
        autoComplete="username"
        autoCapitalize="none"
        defaultValue={state.values?.username}
        errors={state.errors?.username}
        required
      />
      <FormField
        name="password"
        label={t("Password")}
        type="password"
        autoComplete="current-password"
        errors={state.errors?.password}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? t("Signing in…") : t("Sign in")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("No account?")}{" "}
        <Link href="/register" className="font-medium text-foreground underline underline-offset-4">
          {t("Register")}
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">
        {t("Forgot your password? Contact an administrator to reset it.")}
      </p>
    </form>
  );
}
