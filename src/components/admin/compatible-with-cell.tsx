"use client";
// Polje "Compatible with" u listi delova: tekst se menja na licu mesta i čuva kad polje izgubi fokus
// (ili na Ctrl+Enter), bez otvaranja dela.
import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { inputClass } from "./document-form";

export function CompatibleWithCell({
  value,
  label,
  save,
}: {
  value: string | null;
  /** Šifra dela, za čitače ekrana. */
  label: string;
  save: (text: string) => Promise<{ error?: string; value?: string | null }>;
}) {
  const t = useT();
  const [saved, setSaved] = useState(value ?? "");
  const [text, setText] = useState(value ?? "");
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (text.trim() === saved.trim()) return;
    startTransition(async () => {
      const result = await save(text);
      if (result.error) {
        setStatus("error");
        setError(result.error);
        return;
      }
      const next = result.value ?? "";
      setSaved(next);
      setText(next);
      setStatus("saved");
      setError(null);
    });
  };

  return (
    <div className="grid gap-1">
      <textarea
        aria-label={t("Compatible with: {name}", { name: label })}
        value={text}
        rows={2}
        maxLength={2000}
        placeholder="—"
        onChange={(e) => {
          setText(e.target.value);
          setStatus(null);
        }}
        onBlur={submit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") {
            setText(saved);
            setStatus(null);
          }
        }}
        className={`min-w-56 py-1 text-sm ${inputClass}`}
      />
      {pending && <span className="text-xs text-muted-foreground">{t("Saving…")}</span>}
      {!pending && status === "saved" && <span className="text-xs text-green-700">{t("Saved")}</span>}
      {!pending && status === "error" && error && <span className="text-xs text-destructive">{t.raw(error)}</span>}
    </div>
  );
}
