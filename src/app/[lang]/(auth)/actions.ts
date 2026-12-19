"use server";
// Server Actions for sign-in, registration, password change and sign-out.
// They run only on the server; the browser sends the form and gets a FormState back.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, localeForCountry } from "@/lib/i18n/config";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser, requireUser } from "@/lib/auth/dal";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/auth/password";
import { loginBlocked, registerBlocked } from "@/lib/auth/rate-limit";
import {
  clientIp,
  createSession,
  deleteCurrentSession,
  deleteOtherSessions,
} from "@/lib/auth/session";
import {
  ChangePasswordSchema,
  LoginSchema,
  RegisterSchema,
  fieldErrors,
  formValues,
  type FormState,
} from "@/lib/auth/validation";

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["username"]);
  const parsed = LoginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }
  const { username, password } = parsed.data;

  const user = await db.user.findUnique({
    where: { username },
    select: { id: true, passwordHash: true, status: true, mustChangePassword: true, language: true, country: { select: { code: true } } },
  });
  const ipAddress = await clientIp();
  // Too many failed attempts for this account or from this address: wait, the password isn't even checked.
  if (await loginBlocked(user?.id ?? null, ipAddress)) {
    return { message: "Too many failed sign-in attempts. Try again in 15 minutes.", values };
  }
  // We check the password even when the user doesn't exist, so the response takes the same time.
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

  if (!user || !passwordOk) {
    // We also log unknown usernames (without an ID), so attempts from the same address are counted.
    await writeAudit({ action: "LOGIN_FAILED", entityType: "User", entityId: user?.id ?? null, ipAddress });
    // Same message for a wrong username and a wrong password: we don't reveal which usernames exist.
    return { message: "Invalid username or password.", values };
  }
  if (user.status === "PENDING") {
    return { message: "Your account is waiting for approval by an administrator.", values };
  }
  if (user.status === "DEACTIVATED") {
    return { message: "Your account has been deactivated. Contact an administrator.", values };
  }

  await createSession(user.id);
  // Site language: the one saved on the account. Older accounts without one get the language
  // picked on the sign-in page, and only then the language of their country.
  const cookieStore = await cookies();
  const chosen = cookieStore.get(LOCALE_COOKIE)?.value;
  const language = isLocale(user.language) ? user.language : isLocale(chosen) ? chosen : localeForCountry(user.country?.code);
  cookieStore.set(LOCALE_COOKIE, language, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await writeAudit({ action: "LOGIN", entityType: "User", entityId: user.id, actorId: user.id, ipAddress });

  redirect(user.mustChangePassword ? "/change-password" : "/");
}

const REGISTER_FIELDS = [
  "firstName",
  "lastName",
  "companyName",
  "language",
  "email",
  "username",
] as const;

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, REGISTER_FIELDS);
  if (await registerBlocked(await clientIp())) {
    return { message: "Too many registrations from your network. Try again in an hour.", values };
  }
  const parsed = RegisterSchema.safeParse({
    ...values,
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values };
  }
  const { firstName, lastName, companyName, language, email, username, password } = parsed.data;
  const data = { firstName, lastName, companyName, language, email, username };

  const existing = await db.user.findMany({
    where: { OR: [{ username: data.username }, { email: data.email }] },
    select: { username: true, email: true },
  });
  if (existing.length > 0) {
    return {
      errors: {
        username: existing.some((u) => u.username === data.username)
          ? ["This username is already taken."]
          : undefined,
        email: existing.some((u) => u.email === data.email)
          ? ["An account with this email already exists."]
          : undefined,
      },
      values,
    };
  }

  const user = await db.user.create({
    data: { ...data, passwordHash: await hashPassword(password) }, // status is PENDING by default
    select: { id: true, username: true },
  });
  // Show the rest of the site in the language they picked right away.
  (await cookies()).set(LOCALE_COOKIE, language, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
  await writeAudit({
    action: "REGISTER",
    entityType: "User",
    entityId: user.id,
    actorId: user.id,
    after: { username: user.username, status: "PENDING" },
    ipAddress: await clientIp(),
  });

  return {
    success: true,
    message: "Registration received. You can sign in once an administrator approves your account.",
  };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const current = await requireUser({ allowPasswordChange: true });

  const parsed = ChangePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error) };
  }

  const user = await db.user.findUniqueOrThrow({
    where: { id: current.id },
    select: { passwordHash: true },
  });
  if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return { errors: { currentPassword: ["Current password is not correct."] } };
  }

  await db.user.update({
    where: { id: current.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword), mustChangePassword: false },
  });
  // A new password signs out all other devices; this one stays signed in.
  await deleteOtherSessions(current.id);
  await writeAudit({
    action: "PASSWORD_CHANGE",
    entityType: "User",
    entityId: current.id,
    actorId: current.id,
    ipAddress: await clientIp(),
  });

  // Temporary password: the user only now gets into the portal. Otherwise they stay on the profile with a message.
  if (current.mustChangePassword) redirect("/");
  return { success: true, message: "Password changed. Other devices were signed out." };
}

export async function logout(): Promise<void> {
  const user = await getCurrentUser();
  await deleteCurrentSession();
  if (user) {
    await writeAudit({
      action: "LOGOUT",
      entityType: "User",
      entityId: user.id,
      actorId: user.id,
      ipAddress: await clientIp(),
    });
  }
  redirect("/"); // back to the site as a visitor
}
