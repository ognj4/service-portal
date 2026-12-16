// Pravila za forme (Zod). Ista pravila važe na serveru bez obzira šta browser pošalje.
// Poruke su engleski tekst; prikazuju se prevedene preko kataloga (src/lib/i18n/catalog/auth.ts).
import * as z from "zod";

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

export const RegisterSchema = z
  .object({
    firstName: requiredText("First name", 100),
    lastName: requiredText("Last name", 100),
    companyName: requiredText("Company", 200),
    countryId: z.string().min(1, { error: "Select a country." }),
    email: z.email({ error: "Enter a valid email address." }).trim().toLowerCase().max(254),
    username: usernameSchema,
    password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const LoginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, { error: "Enter your username." }),
  password: z.string().min(1, { error: "Enter your password." }),
});

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "Enter your current password." }),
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

/** Stanje forme koje Server Action vraća browseru (greške po poljima i opšta poruka). */
export type FormState = {
  errors?: Record<string, string[] | undefined>;
  message?: string;
  success?: boolean;
  values?: Record<string, string>;
};

/** Pretvara FormData u običan objekat sa string vrednostima. */
export function formValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? "")]));
}

/** Greške iz Zod-a grupisane po polju: { username: ["..."], password: ["..."] }. */
export function fieldErrors(error: z.ZodError): FormState["errors"] {
  return z.flattenError(error).fieldErrors as FormState["errors"];
}
