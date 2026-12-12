import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Spaja Tailwind klase i rešava sukobe: cn("p-2", uslov && "p-4") daje "p-4".
// Ovu funkciju koriste sve shadcn/ui komponente.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
