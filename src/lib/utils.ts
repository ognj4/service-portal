import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Merges Tailwind classes and resolves conflicts: cn("p-2", condition && "p-4") gives "p-4".
// All shadcn/ui components use this function.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
