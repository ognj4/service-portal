// Jedno polje forme: natpis, unos i greška ispod (ako je server vratio grešku za to polje).
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FormField({
  name,
  label,
  errors,
  ...inputProps
}: {
  name: string;
  label: string;
  errors?: string[];
} & React.ComponentProps<"input">) {
  const errorId = `${name}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? errorId : undefined}
        {...inputProps}
      />
      {errors && (
        <p id={errorId} className="text-sm text-destructive">
          {errors.join(" ")}
        </p>
      )}
    </div>
  );
}

export function FormMessage({ message, success }: { message?: string; success?: boolean }) {
  if (!message) return null;
  return (
    <p
      role={success ? "status" : "alert"}
      className={
        success
          ? "rounded-md border border-green-600/30 bg-green-600/10 p-3 text-sm"
          : "rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
      }
    >
      {message}
    </p>
  );
}
