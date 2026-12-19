"use client";
// "Favorite" button on the device page. It changes right away and the server updates in the background.
import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { setFavorite } from "@/app/[lang]/favorites/actions";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function FavoriteButton({
  productId,
  initial,
  size = "sm",
}: {
  productId: string;
  initial: boolean;
  size?: "sm" | "default";
}) {
  const t = useT();
  const [favorite, setFavoriteState] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      aria-pressed={favorite}
      disabled={pending}
      onClick={() => {
        const next = !favorite;
        setFavoriteState(next);
        startTransition(async () => setFavoriteState(await setFavorite(productId, next)));
      }}
    >
      <Heart className={cn(favorite && "fill-primary text-primary")} />
      {favorite ? t("In favorites") : t("Add to favorites")}
    </Button>
  );
}
