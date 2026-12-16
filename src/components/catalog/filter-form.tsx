"use client";
// GET forma filtera koja u adresu upisuje samo popunjena polja (/parts?brand=villager,
// a ne /parts?q=&brand=villager&category=). Isto ime može više puta (više štikliranih opcija).
// Bez JavaScripta radi kao obična forma.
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
