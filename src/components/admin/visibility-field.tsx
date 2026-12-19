"use client";
// Visibility picker for a document or service info: public (everyone) or internal (employees,
// technicians and admins). Only admins see it; technicians post internal items and an admin decides later.
// Public documents are also open to visitors without an account; service info never is.
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";

/** `selectClass`: same look as the other form fields (inputClass from document-form). */
export function VisibilityField({ value, errors, selectClass }: { value: string; errors?: string[]; selectClass: string }) {
  const t = useT();
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="visibility">{t("Visibility")}</Label>
      <select
        id="visibility"
        name="visibility"
        defaultValue={value}
        aria-invalid={errors ? true : undefined}
        aria-describedby="visibility-help"
        className={`h-9 ${selectClass}`}
      >
        <option value="PUBLIC">{t("Public: everyone")}</option>
        <option value="INTERNAL">{t("Internal: employees and technicians")}</option>
      </select>
      <p id="visibility-help" className="text-xs text-muted-foreground">
        {t("Users never see internal items, their files or notifications about them.")}{" "}
        {t("Public documents are also visible to visitors who are not signed in. Service info is only for signed-in users.")}
      </p>
    </div>
  );
}
