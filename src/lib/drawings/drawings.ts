// Pravila za crteže (exploded view): polja forme i provera fajlova.
import { z } from "zod";

export const DrawingSchema = z.object({
  title: z.string().trim().min(1, { error: "Enter a title, e.g. Engine." }).max(200, { error: "Title is too long." }),
  revisionId: z.string().transform((v) => v || null),
});

export const DRAWING_FIELDS = ["title", "revisionId"] as const;

export const DRAWING_PDF_ACCEPT = ".pdf,application/pdf";
export const DRAWING_SVG_ACCEPT = ".svg,image/svg+xml";
