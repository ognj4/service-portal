"use server";
// Korisnik šalje povratnu informaciju; admin je označava kao rešenu.
import { after } from "next/server";
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth/dal";
import { absoluteUrl } from "@/lib/notifications/content";
import { portalBaseUrl, sendPlainEmail } from "@/lib/notifications/notifications";
import { FEEDBACK_PER_HOUR, feedbackEmail, feedbackSchema, safePagePath } from "@/lib/feedback/validation";

export type FeedbackState = {
  ok?: boolean;
  message?: string;
  errors?: { kind?: string[]; message?: string[] };
};

export async function sendFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const user = await requireUser();
  const parsed = feedbackSchema.safeParse({ kind: formData.get("kind"), message: formData.get("message") });
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors;
    return { errors: { kind: fields.kind, message: fields.message } };
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await db.feedback.count({ where: { userId: user.id, createdAt: { gte: hourAgo } } });
  if (recent >= FEEDBACK_PER_HOUR) {
    return { message: "You have sent a lot of feedback in the last hour. Please try again later." };
  }

  const pageUrl = safePagePath(formData.get("page"));
  await db.feedback.create({ data: { ...parsed.data, pageUrl, userId: user.id } });
  revalidatePath("/admin/feedback");

  const to = process.env.FEEDBACK_EMAIL;
  if (to) {
    const baseUrl = await portalBaseUrl();
    const author = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { firstName: true, lastName: true, companyName: true },
    });
    const email = feedbackEmail({
      ...parsed.data,
      author: `${author.firstName} ${author.lastName}`,
      company: author.companyName,
      pageUrl: pageUrl ? absoluteUrl(baseUrl, pageUrl) : null,
      adminUrl: absoluteUrl(baseUrl, "/admin/feedback"),
    });
    after(() => sendPlainEmail(to, email.subject, email.text));
  }

  return { ok: true, message: "Thank you! Your feedback was sent." };
}

export async function setFeedbackDone(id: string, done: boolean): Promise<void> {
  const admin = await requireAdmin();
  await db.feedback.update({
    where: { id },
    data: done
      ? { status: "DONE", resolvedAt: new Date(), resolvedById: admin.id }
      : { status: "NEW", resolvedAt: null, resolvedById: null },
  });
  revalidatePath("/admin/feedback");
}
