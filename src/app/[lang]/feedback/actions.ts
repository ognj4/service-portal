"use server";
// A user sends a device problem report or a suggestion; an admin marks it as resolved.
import { after } from "next/server";
import { revalidatePath } from "@/lib/i18n/revalidate";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth/dal";
import { PUBLIC_PRODUCT } from "@/lib/catalog/queries";
import { absoluteUrl } from "@/lib/notifications/content";
import { portalBaseUrl, sendPlainEmail } from "@/lib/notifications/notifications";
import { checkImage } from "@/lib/storage/file-type";
import { storeImage } from "@/lib/storage/files";
import type { PickedProduct } from "@/components/admin/product-picker";
import {
  FEEDBACK_MAX_IMAGES,
  FEEDBACK_PER_HOUR,
  feedbackEmail,
  feedbackSchema,
  safePagePath,
} from "@/lib/feedback/validation";
import { textContains, cleanSearchText } from "@/lib/search-text";

export type FeedbackState = {
  ok?: boolean;
  message?: string;
  errors?: {
    kind?: string[];
    productId?: string[];
    purchaseDate?: string[];
    serialNumber?: string[];
    message?: string[];
    images?: string[];
  };
};

/** Published devices for the form picker (name, model designation, article number or brand). */
export async function searchFeedbackProducts(query: string): Promise<PickedProduct[]> {
  await requireUser();
  const q = cleanSearchText(query);
  if (q.length < 2) return [];
  const contains = textContains(q);
  const products = await db.productModel.findMany({
    where: {
      ...PUBLIC_PRODUCT,
      OR: [{ name: contains }, { modelDesignation: contains }, { articleNumber: contains }, { brand: { name: contains } }],
    },
    orderBy: [{ name: "asc" }, { articleNumber: "asc" }],
    take: 20,
    select: { id: true, name: true, articleNumber: true, modelDesignation: true, brand: { select: { name: true } } },
  });
  return products.map((p) => ({ ...p, brand: p.brand.name }));
}

/** Images from the form, checked. Returns an error for the first bad image. */
async function readImages(formData: FormData): Promise<File[] | { error: string }> {
  const files = formData.getAll("images").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > FEEDBACK_MAX_IMAGES) return { error: `Attach at most ${FEEDBACK_MAX_IMAGES} photos.` };
  for (const file of files) {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const error = checkImage(file.name, file.size, head);
    if (error) return { error };
  }
  return files;
}

export async function sendFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const user = await requireUser();
  const parsed = feedbackSchema.safeParse({
    kind: formData.get("kind"),
    productId: formData.get("productId") ?? undefined,
    purchaseDate: formData.get("purchaseDate"),
    serialNumber: formData.get("serialNumber"),
    message: formData.get("message"),
  });
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors as FeedbackState["errors"] & object;
    return {
      errors: {
        kind: fields.kind,
        productId: fields.productId,
        purchaseDate: fields.purchaseDate,
        serialNumber: fields.serialNumber,
        message: fields.message,
      },
    };
  }
  const input = parsed.data;

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recent = await db.feedback.count({ where: { userId: user.id, createdAt: { gte: hourAgo } } });
  if (recent >= FEEDBACK_PER_HOUR) {
    return { message: "You have sent a lot of feedback in the last hour. Please try again later." };
  }

  // Device and images apply only to problem reports.
  let product: { id: string; name: string; articleNumber: string; brand: { name: string } } | null = null;
  let images: File[] = [];
  if (input.kind === "DEVICE_ISSUE") {
    product = await db.productModel.findFirst({
      where: { id: input.productId, ...PUBLIC_PRODUCT },
      select: { id: true, name: true, articleNumber: true, brand: { select: { name: true } } },
    });
    if (!product) return { errors: { productId: ["Choose the device."] } };
    const read = await readImages(formData);
    if ("error" in read) return { errors: { images: [read.error] } };
    images = read;
  }

  const stored = [];
  for (const file of images) stored.push(await storeImage(file, user.id));

  const pageUrl = safePagePath(formData.get("page"));
  await db.feedback.create({
    data: {
      kind: input.kind,
      message: input.message,
      pageUrl,
      userId: user.id,
      productModelId: product?.id ?? null,
      purchaseDate: input.kind === "DEVICE_ISSUE" ? input.purchaseDate : null,
      serialNumber: input.kind === "DEVICE_ISSUE" ? input.serialNumber : null,
      images: { create: stored.map((file, sortOrder) => ({ fileId: file.id, sortOrder })) },
    },
  });
  revalidatePath("/admin/feedback");

  const to = process.env.FEEDBACK_EMAIL;
  if (to) {
    const baseUrl = await portalBaseUrl();
    const author = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { firstName: true, lastName: true, companyName: true, email: true },
    });
    const email = feedbackEmail({
      kind: input.kind,
      message: input.message,
      author: `${author.firstName} ${author.lastName}`,
      company: author.companyName,
      email: author.email,
      product: product ? `${product.brand.name} ${product.name} (${product.articleNumber})` : null,
      purchaseDate: input.kind === "DEVICE_ISSUE" ? input.purchaseDate : null,
      serialNumber: input.kind === "DEVICE_ISSUE" ? input.serialNumber : null,
      imageCount: stored.length,
      pageUrl: pageUrl ? absoluteUrl(baseUrl, pageUrl) : null,
      adminUrl: absoluteUrl(baseUrl, `/admin/feedback?kind=${input.kind}`),
    });
    // Replying to the email goes straight to the user who sent the message.
    after(() => sendPlainEmail(to, email.subject, email.text, { replyTo: author.email }));
  }

  return {
    ok: true,
    message: input.kind === "DEVICE_ISSUE" ? "Thank you! Your report was sent." : "Thank you! Your feedback was sent.",
  };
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
