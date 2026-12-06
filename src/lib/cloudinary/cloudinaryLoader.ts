import type { ImageLoaderProps } from "next/image";
import { getOptimizedImageUrl } from "@/lib/cloudinary/cloudinaryUtils";
export default function cloudinaryLoader({
  src,
  width,
  quality,
}: ImageLoaderProps): string {
  return getOptimizedImageUrl(src, width, { quality });
}
