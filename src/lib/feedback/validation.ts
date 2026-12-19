// Feedback: types, form checks and the email text for admins.
import { z } from "zod";
import type { FeedbackKind } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

/** The first type is the form default. */
export const FEEDBACK_KINDS = ["DEVICE_ISSUE", "SUGGESTION"] as const satisfies readonly FeedbackKind[];

export const FEEDBACK_KIND_LABELS = {
  DEVICE_ISSUE: "Report a device problem",
  SUGGESTION: "Suggestion for improvement",
} as const satisfies Record<FeedbackKind, MessageKey>;

export const FEEDBACK_KIND_HINTS = {
  DEVICE_ISSUE: "A fault, defect or recurring problem on a device.",
  SUGGESTION: "An idea for the portal, wrong or missing data, or anything else.",
} as const satisfies Record<FeedbackKind, MessageKey>;

export function parseFeedbackKind(value: unknown): FeedbackKind | null {
  return FEEDBACK_KINDS.find((kind) => kind === value) ?? null;
}

export const FEEDBACK_MAX_LENGTH = 4000;
/** Max images per problem report. */
export const FEEDBACK_MAX_IMAGES = 5;
/** Max messages per user per hour, so the form can't be abused. */
export const FEEDBACK_PER_HOUR = 20;

/** Only a path inside the portal (starts with a single "/"), so the link in admin can't lead to another site. */
export function safePagePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.length > 500) return null;
  return path;
}

/** The URL part after /products/ (device link), if the page is a device page. */
export function productLinkFromPath(path: string | null): string | null {
  const match = path?.match(/^\/products\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const message = z
  .string()
  .trim()
  .min(5, "Please write a few words.")
  .max(FEEDBACK_MAX_LENGTH, `At most ${FEEDBACK_MAX_LENGTH} characters.`);

/** Short free-text field (purchase date, serial number); empty = null. */
const shortText = z
  .string()
  .trim()
  .max(100, "At most 100 characters.")
  .nullish()
  .transform((value) => value || null);

export const feedbackSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({
      kind: z.literal("DEVICE_ISSUE"),
      productId: z.string({ message: "Choose the device." }).trim().min(1, "Choose the device."),
      purchaseDate: shortText,
      serialNumber: shortText,
      message,
    }),
    z.object({ kind: z.literal("SUGGESTION"), message }),
  ],
  { message: "Choose what the feedback is about." },
);

export type FeedbackInput = z.infer<typeof feedbackSchema>;

export function feedbackEmail(input: {
  kind: FeedbackKind;
  message: string;
  author: string;
  company: string | null;
  email: string;
  product: string | null;
  purchaseDate?: string | null;
  serialNumber?: string | null;
  imageCount: number;
  pageUrl: string | null;
  adminUrl: string;
}): { subject: string; text: string } {
  const label = FEEDBACK_KIND_LABELS[input.kind];
  const lines = [
    `${label} — ${input.author}${input.company ? ` (${input.company})` : ""}, ${input.email}`,
    input.product ? `Device: ${input.product}` : null,
    input.serialNumber ? `Serial number: ${input.serialNumber}` : null,
    input.purchaseDate ? `Purchased: ${input.purchaseDate}` : null,
    input.pageUrl ? `Page: ${input.pageUrl}` : null,
    input.imageCount > 0 ? `Photos: ${input.imageCount} (see the admin page)` : null,
    "",
    input.message,
    "",
    `All feedback: ${input.adminUrl}`,
  ].filter((line) => line !== null);
  const subject = input.product ? `${label}: ${input.product}` : `Feedback: ${label}`;
  return { subject, text: lines.join("\n") };
}
