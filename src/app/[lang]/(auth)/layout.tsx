// Shared layout for the sign-in pages: logo at the top, a card with the form in the middle.
import { LanguageButton } from "@/components/language-button";
import { Logo } from "@/components/logo";

// The "(auth)" folder in brackets is not part of the URL: /login, not /auth/login.
export default function AuthLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-12">
      <LanguageButton tone="light" className="absolute top-4 right-4" />
      <Logo className="text-lg" />
      {children}
    </div>
  );
}
