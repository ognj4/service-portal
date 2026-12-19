"use client";
// Checkbox in a GET filter form: a change submits the form right away. Without JavaScript the Filter button works.
import type { ComponentProps } from "react";

export function AutoSubmitCheckbox(props: Omit<ComponentProps<"input">, "type" | "onChange">) {
  return <input {...props} type="checkbox" onChange={(event) => event.currentTarget.form?.requestSubmit()} />;
}
