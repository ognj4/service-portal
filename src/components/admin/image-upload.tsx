"use client";
// Forma za slanje slika (jedne ili više). Server proverava svaku sliku;
// ovde je samo izbor fajlova i poruka o rezultatu.
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { UploadState } from "@/app/admin/images/actions";

const ACCEPT = "image/jpeg,image/png,image/webp";

export function ImageUpload({
  action: serverAction,
  multiple = false,
  label,
}: {
  action: (prev: UploadState, formData: FormData) => Promise<UploadState>;
  multiple?: boolean;
  label: string;
}) {
  const [state, action, pending] = useActionState(serverAction, {});
  const name = multiple ? "images" : "image";
  return (
    <form action={action} className="grid gap-2">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={name}
          name={name}
          type="file"
          accept={ACCEPT}
          multiple={multiple}
          required
          className="max-w-full text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        JPG, PNG or WebP, up to 10 MB{multiple ? " each, up to 10 at once" : ""}.
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="text-sm text-green-700">
          {state.success}
        </p>
      )}
    </form>
  );
}
