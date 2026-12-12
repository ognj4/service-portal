// Zajednički izgled za stranice bez prijave: logo gore, kartica sa formom u sredini.
// Folder "(auth)" u zagradama ne ulazi u URL: /login, a ne /auth/login.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-12">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-sm bg-primary" aria-hidden />
        <span className="font-semibold">Service Portal</span>
      </div>
      {children}
    </div>
  );
}
