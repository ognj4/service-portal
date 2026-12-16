// Stalna pozadina uvodnog dela početne strane: slika koju admin postavi na /admin/slides,
// sa tamnim prelazom da se naslov i pretraga levo dobro čitaju. Bez slike ostaje tamni prelaz sekcije.
// Ide preko cele sekcije (absolute, z-0); sadržaj sekcije je iznad (z-30).
import Image from "next/image";

export function HeroBackground({ fileId }: { fileId: string | null }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      {fileId && (
        <Image
          src={`/api/files/${fileId}`}
          alt=""
          fill
          sizes="100vw"
          unoptimized
          priority
          className="animate-[hero-fade-in_1s_ease-out] object-cover motion-reduce:animate-none"
        />
      )}
      <div className="absolute inset-0 bg-stone-950/70 lg:bg-transparent lg:bg-gradient-to-r lg:from-stone-950 lg:via-stone-950/75 lg:to-stone-950/25" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-stone-950/80 to-transparent" />
      <div className="absolute -top-32 right-0 size-[32rem] rounded-full bg-primary/10 blur-3xl" />
    </div>
  );
}
