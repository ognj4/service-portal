// Service info and bulletins: types and form checks. Pure functions, easy to test.
import * as z from "zod";
import { isLanguageCode, visibilityField } from "@/lib/documents/documents";
import type { Prisma } from "@/generated/prisma/client";
import type { ServiceInfoType } from "@/generated/prisma/enums";
import { canSeeServiceInfo, visibleVisibilities, type ViewerRole } from "@/lib/auth/roles";
import type { MessageKey } from "@/lib/i18n/translate";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export const SERVICE_INFO_TYPE_LABELS = {
  SERVICE_BULLETIN: "Service bulletin",
  TECHNICAL_BULLETIN: "Technical bulletin",
  SERVICE_INFORMATION: "Service information",
  TECHNICAL_NOTE: "Technical note",
  KNOWN_ISSUE: "Known issue",
  REPAIR_INSTRUCTIONS: "Repair instructions",
  TECHNICAL_MODIFICATION: "Technical modification",
  REPLACEMENT_INSTRUCTIONS: "Replacement instructions",
} as const satisfies Record<ServiceInfoType, MessageKey>;

export const SERVICE_INFO_TYPES = Object.keys(SERVICE_INFO_TYPE_LABELS) as ServiceInfoType[];

export function isServiceInfoType(value: string): value is ServiceInfoType {
  return Object.hasOwn(SERVICE_INFO_TYPE_LABELS, value);
}

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} is too long.` })
    .transform((v) => v || null);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const ServiceInfoSchema = z.object({
  // Number: trimmed, upper case (e.g. SB-2026-001).
  number: z.string().trim().toUpperCase().min(1, { error: "Number is required, e.g. SB-2026-001." }).max(50, { error: "Number is too long." }),
  title: z.string().trim().min(1, { error: "Title is required." }).max(200, { error: "Title is too long." }),
  type: z.string().refine(isServiceInfoType, { error: "Select a type." }),
  summary: optionalText("Summary", 5000),
  ...translationShape({ title: 200, summary: 5000 }),
  serialApplicability: optionalText("Serial numbers", 500),
  issueDate: z
    .string()
    .trim()
    .refine((v) => v === "" || (DATE_PATTERN.test(v) && !Number.isNaN(Date.parse(v))), { error: "Enter a valid date." })
    .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  brandId: z.string().transform((v) => v || null),
  visibility: visibilityField,
  // Comes from the form as "en,sr" (see documentFormValues).
  languages: z
    .string()
    .transform((v) => [...new Set(v.split(",").filter(Boolean))])
    .refine((codes) => codes.every(isLanguageCode), { error: "Unknown language." }),
});

export const SERVICE_INFO_TRANSLATED = ["title", "summary"] as const;
export const SERVICE_INFO_FIELDS = [
  "number",
  "title",
  "type",
  "summary",
  "serialApplicability",
  "issueDate",
  "brandId",
  "visibility",
  ...translationKeys(SERVICE_INFO_TRANSLATED),
] as const;

/** What users see: published, and the brand (if any) is active. Visibility is checked by serviceInfoVisibleTo. */
export const PUBLIC_SERVICE_INFO: Prisma.ServiceInfoWhereInput = {
  publishStatus: "PUBLISHED",
  OR: [{ brandId: null }, { brand: { status: "ACTIVE" } }],
};

/**
 * Service info this role can see: published, active brand, and public (internal only for staff).
 * Visitors get a filter that matches nothing, so a page that forgets to check still shows nothing.
 */
export function serviceInfoVisibleTo(role: ViewerRole): Prisma.ServiceInfoWhereInput {
  if (!canSeeServiceInfo(role)) return { id: { in: [] } };
  return { ...PUBLIC_SERVICE_INFO, visibility: { in: visibleVisibilities(role) } };
}
