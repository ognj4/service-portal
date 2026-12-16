"use client";
// Forma "Utisci i predlozi": podrazumevano prijava problema za uređaj (uređaj, opis, slike),
// a druga vrsta je predlog za unapređenje (sajt, podaci, opšte).
import { useActionState, useState } from "react";
import Link from "next/link";
import { searchFeedbackProducts, sendFeedback } from "@/app/[lang]/feedback/actions";
import { FormMessage } from "@/components/auth/form-field";
import { ProductPicker, type PickedProduct } from "@/components/admin/product-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FEEDBACK_KINDS,
  FEEDBACK_KIND_HINTS,
  FEEDBACK_KIND_LABELS,
  FEEDBACK_MAX_IMAGES,
  FEEDBACK_MAX_LENGTH,
} from "@/lib/feedback/validation";
import { IMAGE_ACCEPT } from "@/lib/storage/file-type";
import type { FeedbackKind } from "@/generated/prisma/enums";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const fieldError = "text-sm text-destructive";

export function FeedbackForm({
  page,
  initialKind,
  initialProduct,
}: {
  page: string | null;
  initialKind: FeedbackKind;
  initialProduct: PickedProduct | null;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(sendFeedback, {});
  const [kind, setKind] = useState<FeedbackKind>(initialKind);
  const [products, setProducts] = useState<PickedProduct[]>(initialProduct ? [initialProduct] : []);
  const [message, setMessage] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const errors = state.errors ?? {};
  const deviceIssue = kind === "DEVICE_ISSUE";
  const showError = (list: string[] | undefined) =>
    list && <p className={fieldError}>{list.map((error) => t.raw(error)).join(" ")}</p>;

  if (state.ok) {
    return (
      <div className="grid gap-4">
        <FormMessage message={state.message} success />
        <div className="flex gap-2">
          {page && (
            <Button variant="outline" asChild>
              <Link href={page}>{t("Back to the page")}</Link>
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href="/">{t("Home")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5">
      <FormMessage message={state.message} />
      {page && <input type="hidden" name="page" value={page} />}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t("What is it about?")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {FEEDBACK_KINDS.map((value) => (
            <label
              key={value}
              className={cn(
                "grid cursor-pointer gap-1 rounded-lg border bg-card px-3 py-2.5 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                kind === value ? "border-primary ring-1 ring-primary" : "hover:bg-muted/60",
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="accent-primary"
                />
                {t(FEEDBACK_KIND_LABELS[value])}
              </span>
              <span className="text-xs text-muted-foreground">{t(FEEDBACK_KIND_HINTS[value])}</span>
            </label>
          ))}
        </div>
        {showError(errors.kind)}
      </fieldset>

      {deviceIssue && (
        <div className="grid gap-2">
          <Label>{t("Device")}</Label>
          <ProductPicker
            name="productId"
            value={products}
            onChange={(next) => setProducts(next.slice(-1))}
            search={searchFeedbackProducts}
            label={t("Device")}
          />
          {showError(errors.productId)}
        </div>
      )}

      {deviceIssue && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor="serialNumber">{t("Serial number")}</Label>
            <Input
              id="serialNumber"
              name="serialNumber"
              maxLength={100}
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder={t("As written on the machine's label")}
              aria-invalid={errors.serialNumber ? true : undefined}
            />
            {showError(errors.serialNumber)}
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor="purchaseDate">{t("When was the device bought?")}</Label>
            <Input
              id="purchaseDate"
              name="purchaseDate"
              maxLength={100}
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              placeholder={t("e.g. March 2025")}
              aria-invalid={errors.purchaseDate ? true : undefined}
            />
            {showError(errors.purchaseDate)}
          </div>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="message">{deviceIssue ? t("Describe the problem") : t("Message")}</Label>
        <textarea
          id="message"
          name="message"
          rows={6}
          required
          minLength={5}
          maxLength={FEEDBACK_MAX_LENGTH}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            deviceIssue
              ? t("What happens, when it happens, serial number or revision if you know it…")
              : t("What would make the portal better, or which data is wrong or missing…")
          }
          aria-invalid={errors.message ? true : undefined}
          className="rounded-md border bg-card px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {showError(errors.message)}
      </div>

      {deviceIssue && (
        <div className="grid gap-2">
          <Label htmlFor="images">{t("Photos (optional)")}</Label>
          <input
            id="images"
            name="images"
            type="file"
            accept={IMAGE_ACCEPT}
            multiple
            className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
          />
          <p className="text-xs text-muted-foreground">
            {t("JPG, PNG or WebP, up to 10 MB each, at most {count} photos.", { count: FEEDBACK_MAX_IMAGES })}
          </p>
          {showError(errors.images)}
        </div>
      )}

      {page && <p className="text-xs text-muted-foreground">{t("Sent from: {page}", { page })}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? t("Sending…") : deviceIssue ? t("Send report") : t("Send suggestion")}
      </Button>
    </form>
  );
}
