"use client";
// Kvačica u GET formi filtera: promena odmah šalje formu. Bez JavaScripta radi dugme Filtriraj.
import type { ComponentProps } from "react";

export function AutoSubmitCheckbox(props: Omit<ComponentProps<"input">, "type" | "onChange">) {
  return <input {...props} type="checkbox" onChange={(event) => event.currentTarget.form?.requestSubmit()} />;
}
