import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getPhotoAlt } from "@/lib/utils/photo";
import type { Photo } from "@/types";
export default function PhotoCard({
  photo,
  preload = false,
  loading,
  fetchPriority,
}: {
  photo: Photo;
  preload?: boolean;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
}) {
  const aspectRatio =
    photo.width && photo.height ? photo.width / photo.height : 1;
  const title = photo.title || "Untitled Momented";
  const alt = getPhotoAlt(photo);
  return (
    <div className="group block w-full">
      <Link
        href={`/photo/${photo.id}`}
        aria-label={`${title}${photo.camera_model ? `, shot on ${photo.camera_model}` : ""}`}
        className="focus-media relative block w-full photo-frame overflow-hidden"
        style={{ aspectRatio: `${aspectRatio}` }}
      >
        <Image
          src={photo.cloudinary_url}
          alt={alt}
          width={photo.width || 800}
          height={photo.height || 600}
          preload={preload}
          loading={loading}
          fetchPriority={fetchPriority}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1536px) 33vw, 480px"
          className="h-full w-full object-cover transition-transform duration-700 ease-editorial group-hover:scale-102"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col justify-end p-4 opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 bg-linear-to-t from-black/60 via-transparent to-transparent sm:p-5"
        >
          <div className="flex items-end justify-end">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/15 text-white backdrop-blur-md shadow-xs transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
              <ArrowUpRight size={14} aria-hidden="true" />
            </span>
          </div>
        </div>
      </Link>
      <div className="mt-2.5 flex items-baseline justify-between gap-3 px-0.5">
        <Link
          href={`/photo/${photo.id}`}
          className="truncate text-[13px] font-normal text-ink/90 hover:text-ink transition-colors"
        >
          {title}
        </Link>
        {photo.camera_model ? (
          <span className="shrink-0 font-mono text-[11px] text-muted">
            {photo.camera_model}
          </span>
        ) : (
          <span className="shrink-0 font-mono text-[11px] text-muted/60">
            CC0
          </span>
        )}
      </div>
    </div>
  );
}
