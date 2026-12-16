// Zajednički izgled za stranice bez prijave: logo gore, kartica sa formom u sredini.
import { LanguageButton } from "@/components/language-button";
import { Logo } from "@/components/logo";

// Folder "(auth)" u zagradama ne ulazi u URL: /login, a ne /auth/login.
export default function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-12">
      <LanguageButton className="absolute top-4 right-4 border-border text-foreground hover:bg-muted hover:text-foreground [&_option]:text-foreground" />
      <Logo className="text-lg" />
      {children}
    </div>
  );
}
