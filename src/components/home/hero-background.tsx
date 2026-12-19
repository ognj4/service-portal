// Fixed background of the home page intro: an image the admin sets on /admin/slides,
// with a dark gradient so the title and search on the left are easy to read. Without an image the section's dark gradient stays.
// Covers the whole section (absolute, z-0); the section content is above it (z-30).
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
