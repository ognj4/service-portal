"use client";
// GET filter form that puts only filled-in fields into the URL (/parts?brand=villager,
// not /parts?q=&brand=villager&category=). The same name can appear several times (several checked options).
// Without JavaScript it works as a normal form.
import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";

export function FilterForm({
  action,
  keepScroll = false,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: string; keepScroll?: boolean }) {
  const router = useRouter();
  return (
    <form
      {...props}
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(event.currentTarget)) {
          if (typeof value === "string" && value.trim() !== "") query.append(key, value.trim());
        }
        const search = query.toString();
        router.push(search ? `${action}?${search}` : action, { scroll: !keepScroll });
      }}
    />
  );
}
