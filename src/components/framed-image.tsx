// Slika u okviru stalne razmere. Okvir je uvek iste veličine, a slika se smanji ili uveća
// da stane cela u njega (bez sečenja), bez obzira na veličinu i oblik originala.
import Image from "next/image";
import { cn } from "@/lib/utils";

const RATIOS = {
  product: "aspect-[4/3]", // fotografije uređaja
  tile: "aspect-[3/2]", // logo brenda, slika kategorije
  square: "aspect-square", // sličice
} as const;

export function FramedImage({
  fileId,
  alt,
  ratio = "product",
  sizes = "400px",
  className,
}: {
  fileId: string;
  alt: string;
  ratio?: keyof typeof RATIOS;
  sizes?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full overflow-hidden bg-white", RATIOS[ratio], className)}>
      <Image
        src={`/api/files/${fileId}`}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized
        className="object-contain p-[6%]"
      />
    </div>
  );
}
