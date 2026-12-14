// Zajednički izgled za stranice bez prijave: logo gore, kartica sa formom u sredini.
import { Logo } from "@/components/logo";

// Folder "(auth)" u zagradama ne ulazi u URL: /login, a ne /auth/login.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-12">
      <Logo className="text-lg" />
      {children}
    </div>
  );
}
