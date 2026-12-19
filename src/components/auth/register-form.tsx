"use client";
// Registration form. Company is optional and there is no country: the user picks the site
// language instead (it is saved on the account and used for emails too).
import { useActionState } from "react";
import Link from "next/link";
import { register } from "@/app/[lang]/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/validation";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { FormField, FormMessage } from "./form-field";

export function RegisterForm({ language }: { language: Locale }) {
  const t = useT();
  const [state, action, pending] = useActionState(register, {});
  const errors = state.errors ?? {};
  const values = state.values ?? {};

  if (state.success) {
    return (
      <div className="grid gap-4">
        <FormMessage message={state.message} success />
        <Button variant="outline" asChild>
          <Link href="/login">{t("Back to sign in")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <FormMessage message={state.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          name="firstName"
          label={t("First name")}
          autoComplete="given-name"
          defaultValue={values.firstName}
          errors={errors.firstName}
          required
        />
        <FormField
          name="lastName"
          label={t("Last name")}
          autoComplete="family-name"
          defaultValue={values.lastName}
          errors={errors.lastName}
          required
        />
      </div>
      <FormField
        name="companyName"
        label={t("Company (optional)")}
        autoComplete="organization"
        defaultValue={values.companyName}
        errors={errors.companyName}
      />
      <div className="grid gap-2">
        <Label htmlFor="language">{t("Site language")}</Label>
        <select
          id="language"
          name="language"
          defaultValue={values.language || language}
          aria-invalid={errors.language ? true : undefined}
          className="h-9 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          required
        >
          {LOCALES.map((code) => (
            <option key={code} value={code}>
              {LOCALE_NAMES[code]}
            </option>
          ))}
        </select>
        {errors.language && <p className="text-sm text-destructive">{errors.language.map((error) => t.raw(error)).join(" ")}</p>}
      </div>
      <FormField
        name="email"
        label={t("Email")}
        type="email"
        autoComplete="email"
        defaultValue={values.email}
        errors={errors.email}
        required
      />
      <FormField
        name="username"
        label={t("Username")}
        autoComplete="username"
        autoCapitalize="none"
        defaultValue={values.username}
        errors={errors.username}
        required
      />
      <FormField
        name="password"
        label={t("Password")}
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        errors={errors.password}
        required
      />
      <FormField
        name="confirmPassword"
        label={t("Confirm password")}
        type="password"
        autoComplete="new-password"
        errors={errors.confirmPassword}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? t("Registering…") : t("Register")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("Already have an account?")}{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          {t("Sign in")}
        </Link>
      </p>
    </form>
  );
}
