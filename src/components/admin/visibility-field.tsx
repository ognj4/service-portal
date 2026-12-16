"use client";
// Izbor vidljivosti dokumenta ili servisne informacije: javno (svi) ili interno (zaposleni,
// serviseri i admini). Vidi ga samo admin; serviser objavljuje interno, a admin kasnije odlučuje.
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";

/** `selectClass`: isti izgled kao ostala polja forme (inputClass iz document-form). */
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
        {t("Users never see internal items, their files or notifications about them.")}
      </p>
    </div>
  );
}
