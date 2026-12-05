// Početna strana za fazu 0. Statična je (ne čita bazu), pa radi i kad baza spava.
// Pravu početnu stranu (pretraga, pločice brendova) pravimo u fazi 2.
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <span className="size-3 rounded-sm bg-primary" aria-hidden />
          <span className="font-semibold">Service Portal</span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start justify-center gap-6 px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">
          Technical documentation in one place
        </h1>
        <p className="max-w-xl text-muted-foreground">
          Manuals, spare parts and exploded drawings for every device. The portal is under
          construction.
        </p>
        <div className="flex gap-3">
          <Button disabled>Sign in</Button>
          <Button variant="outline" asChild>
            <a href="/api/health">System status</a>
          </Button>
        </div>
      </main>
    </div>
  );
}
