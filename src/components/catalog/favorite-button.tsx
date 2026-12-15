"use client";
// Dugme "Favorite" na stranici uređaja. Menja se odmah, a server se ažurira u pozadini.
import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { setFavorite } from "@/app/favorites/actions";
import { Button } from "@/components/ui/button";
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
      {favorite ? "In favorites" : "Add to favorites"}
    </Button>
  );
}
