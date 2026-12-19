"use client";
// Dropdown in a GET filter form: a choice submits the form right away. `resets` are the fields that
// get cleared then (e.g. changing the brand clears category and device). Without JavaScript the Filter button works.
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
