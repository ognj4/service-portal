// Image in a frame with a fixed ratio. The frame is always the same size, and the image shrinks or grows
// to fit inside it whole (no cropping), whatever the size and shape of the original.
import Image from "next/image";
import { cn } from "@/lib/utils";

const RATIOS = {
  product: "aspect-[4/3]", // device photos
  tile: "aspect-[3/2]", // brand logo, category image
  square: "aspect-square", // thumbnails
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
