// Povratne informacije: vrste, provera unosa i tekst mejla adminu.
import { z } from "zod";
import type { FeedbackKind } from "@/generated/prisma/enums";
import type { MessageKey } from "@/lib/i18n/translate";

export const FEEDBACK_KINDS = ["BUG", "DATA_ERROR", "IDEA", "OTHER"] as const satisfies readonly FeedbackKind[];

export const FEEDBACK_KIND_LABELS = {
  BUG: "Something doesn't work",
  DATA_ERROR: "Wrong or missing data",
  IDEA: "Idea or suggestion",
  OTHER: "Other",
} as const satisfies Record<FeedbackKind, MessageKey>;

export const FEEDBACK_MAX_LENGTH = 4000;
/** Najviše poruka po korisniku na sat, da forma ne može da se zloupotrebi. */
export const FEEDBACK_PER_HOUR = 20;

/** Samo putanja u portalu (počinje jednim "/"), da link u adminu ne vodi na drugi sajt. */
export function safePagePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.length > 500) return null;
  return path;
}

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS, { message: "Choose what the feedback is about." }),
  message: z
    .string()
    .trim()
    .min(5, "Please write a few words.")
    .max(FEEDBACK_MAX_LENGTH, `At most ${FEEDBACK_MAX_LENGTH} characters.`),
});

export function feedbackEmail(input: {
  kind: FeedbackKind;
  message: string;
  author: string;
  company: string;
  pageUrl: string | null;
  adminUrl: string;
}): { subject: string; text: string } {
  const label = FEEDBACK_KIND_LABELS[input.kind];
  const lines = [
    `${label} — ${input.author} (${input.company})`,
    input.pageUrl ? `Page: ${input.pageUrl}` : null,
    "",
    input.message,
    "",
    `All feedback: ${input.adminUrl}`,
  ].filter((line) => line !== null);
  return { subject: `Feedback: ${label}`, text: lines.join("\n") };
}
