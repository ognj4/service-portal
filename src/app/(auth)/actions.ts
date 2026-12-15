"use server";
// Server Actions za prijavu, registraciju, promenu lozinke i odjavu.
// Izvršavaju se samo na serveru; browser šalje formu, a dobija nazad FormState.
import { redirect } from "next/navigation";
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
    select: { id: true, passwordHash: true, status: true, mustChangePassword: true },
  });
  const ipAddress = await clientIp();
  // Previše pogrešnih pokušaja za ovaj nalog ili sa ove adrese: čeka se, lozinka se i ne proverava.
  if (await loginBlocked(user?.id ?? null, ipAddress)) {
    return { message: "Too many failed sign-in attempts. Try again in 15 minutes.", values };
  }
  // Proveravamo lozinku i kad korisnik ne postoji, da odgovor traje isto.
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

  if (!user || !passwordOk) {
    // Beležimo i nepostojeća imena (bez ID-ja), da bi se brojali pokušaji sa iste adrese.
    await writeAudit({ action: "LOGIN_FAILED", entityType: "User", entityId: user?.id ?? null, ipAddress });
    // Ista poruka za pogrešno ime i pogrešnu lozinku: ne otkrivamo koja imena postoje.
    return { message: "Invalid username or password.", values };
  }
  if (user.status === "PENDING") {
    return { message: "Your account is waiting for approval by an administrator.", values };
  }
  if (user.status === "DEACTIVATED") {
    return { message: "Your account has been deactivated. Contact an administrator.", values };
  }

  await createSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await writeAudit({ action: "LOGIN", entityType: "User", entityId: user.id, actorId: user.id, ipAddress });

  redirect(user.mustChangePassword ? "/change-password" : "/");
}

const REGISTER_FIELDS = [
  "firstName",
  "lastName",
  "companyName",
  "countryId",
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
  const { firstName, lastName, companyName, countryId, email, username, password } = parsed.data;
  const data = { firstName, lastName, companyName, countryId, email, username };

  const country = await db.country.findUnique({ where: { id: data.countryId } });
  if (!country) {
    return { errors: { countryId: ["Select a country."] }, values };
  }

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
    data: { ...data, passwordHash: await hashPassword(password) }, // status je PENDING (podrazumevano)
    select: { id: true, username: true },
  });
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
  // Nova lozinka odjavljuje sve ostale uređaje; ovaj ostaje prijavljen.
  await deleteOtherSessions(current.id);
  await writeAudit({
    action: "PASSWORD_CHANGE",
    entityType: "User",
    entityId: current.id,
    actorId: current.id,
    ipAddress: await clientIp(),
  });

  // Privremena lozinka: korisnik tek sada ulazi u portal. Inače ostaje na profilu uz poruku.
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
  redirect("/login");
}
