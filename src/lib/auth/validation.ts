// Form rules (Zod). The same rules apply on the server no matter what the browser sends.
// Messages are English text; they are shown translated through the catalog (src/lib/i18n/catalog/auth.ts).
import * as z from "zod";
import { isLocale } from "@/lib/i18n/config";

export const PASSWORD_MIN_LENGTH = 10;

const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` })
  .max(200, { error: "Password is too long." });

const requiredText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: `${label} is required.` })
    .max(max, { error: `${label} is too long.` });

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, { error: "Username must have at least 3 characters." })
  .max(30, { error: "Username must have at most 30 characters." })
  .regex(/^[a-z0-9._-]+$/, {
    error: "Use only letters, numbers, dots, dashes and underscores.",
  });

// Passwords that are long enough but guessed first in every attack (lists of leaked passwords).
const COMMON_PASSWORDS = new Set([
  "1234567890", "0123456789", "0987654321", "1234567891", "1122334455", "1111111111", "12345678910",
  "123456789a", "a123456789", "123456789q", "qwertyuiop", "qwertyuiop1", "qwertyuiop123", "1q2w3e4r5t",
  "1q2w3e4r5t6y", "q1w2e3r4t5", "zaq12wsxcde", "1qaz2wsx3edc", "asdfghjkl1", "asdfghjkl123", "qwerty1234",
  "qwerty12345", "qwerty123456", "password12", "password123", "password1234", "password12345", "passw0rd12",
  "p@ssw0rd123", "iloveyou12", "iloveyou123", "abcdefghij", "abcd123456", "abc1234567", "administrator",
  "admin12345", "admin123456", "welcome123", "letmein123", "changeme123", "lozinka123", "lozinka1234",
  "sifra12345", "geslo12345", "servis1234", "servis12345",
]);

/**
 * Extra password rules that need more than the password itself: it must not contain the username or
 * the email name, must not be a well-known password, and needs a few different characters.
 * Returns the message, or null when the password is fine.
 */
export function passwordProblem(password: string, personal: (string | null | undefined)[] = []): string | null {
  const lower = password.toLowerCase();
  for (const value of personal) {
    const part = value?.toLowerCase().split("@")[0]?.trim();
    if (part && part.length >= 3 && lower.includes(part)) return "Password must not contain your username or email.";
  }
  if (COMMON_PASSWORDS.has(lower) || new Set(lower).size < 4) {
    return "This password is too easy to guess. Choose another one.";
  }
  return null;
}

export const RegisterSchema = z
  .object({
    firstName: requiredText("First name", 100),
    lastName: requiredText("Last name", 100),
    // Optional: end users often have no company. Empty means none.
    companyName: z
      .string()
      .trim()
      .max(200, { error: "Company is too long." })
      .transform((v) => v || null),
    // Site language the user wants (also used for emails).
    language: z.string().refine(isLocale, { error: "Select a language." }),
    email: z.email({ error: "Enter a valid email address." }).trim().toLowerCase().max(254),
    username: usernameSchema,
    password,
    confirmPassword: z.string().max(200),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .superRefine((data, ctx) => {
    const problem = passwordProblem(data.password, [data.username, data.email]);
    if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["password"] });
  });

// Upper limits too: an endless "password" must not reach the hash function.
export const LoginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, { error: "Enter your username." }).max(64, { error: "Username is too long." }),
  password: z.string().min(1, { error: "Enter your password." }).max(200, { error: "Password is too long." }),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "Enter your current password." }).max(200, { error: "Password is too long." }),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    error: "New password must be different from the current one.",
    path: ["newPassword"],
  });

/** Form state a Server Action returns to the browser (errors per field and a general message). */
export type FormState = {
  errors?: Record<string, string[] | undefined>;
  message?: string;
  success?: boolean;
  values?: Record<string, string>;
};

/** Turns FormData into a plain object with string values. */
export function formValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? "")]));
}

/** Zod errors grouped by field: { username: ["..."], password: ["..."] }. */
export function fieldErrors(error: z.ZodError): FormState["errors"] {
  return z.flattenError(error).fieldErrors as FormState["errors"];
}
