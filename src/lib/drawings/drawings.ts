// Pravila za crteže (exploded view): polja forme i provera fajlova.
import { z } from "zod";
import { translationKeys, translationShape } from "@/lib/i18n/translation-fields";

export const DrawingSchema = z.object({
  title: z.string().trim().min(1, { error: "Enter a title, e.g. Engine." }).max(200, { error: "Title is too long." }),
  revisionId: z.string().transform((v) => v || null),
  ...translationShape({ title: 200 }),
});

export const DRAWING_TRANSLATED = ["title"] as const;
export const DRAWING_FIELDS = ["title", "revisionId", ...translationKeys(DRAWING_TRANSLATED)] as const;

export const DRAWING_SVG_ACCEPT = ".svg,image/svg+xml";
