"use client";
// Padajući meni u GET formi filtera: izbor odmah šalje formu. `resets` su polja koja se tada
// brišu (npr. promena brenda briše kategoriju i uređaj). Bez JavaScripta radi dugme Filter.
import type { ComponentProps } from "react";

export function AutoSubmitSelect({ resets = [], ...props }: ComponentProps<"select"> & { resets?: string[] }) {
  return (
    <select
      {...props}
      onChange={(event) => {
        const form = event.currentTarget.form;
        if (!form) return;
        for (const name of resets) {
          const field = form.elements.namedItem(name);
          if (field instanceof HTMLSelectElement || field instanceof HTMLInputElement) field.value = "";
        }
        form.requestSubmit();
      }}
    />
  );
}
