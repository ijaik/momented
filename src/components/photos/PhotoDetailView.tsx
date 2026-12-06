import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import PhotoMediaActions from "@/components/photos/PhotoMediaActions";
import PhotoStageLightbox from "@/components/photos/PhotoStageLightbox";
import { siteConfig } from "@/config/site";
import { formatDownloadFilename } from "@/lib/cloudinary/cloudinaryUtils";
import { getPhotoAlt } from "@/lib/utils/photo";
import type { Photo } from "@/types";

interface PhotoDetailViewProps {
  photo: Photo;
  displayDate: string;
  detailsSlot?: ReactNode;
  prevPhoto?: { id: string; title: string | null } | null;
  nextPhoto?: { id: string; title: string | null } | null;
}
export default function PhotoDetailView({
  photo,
  displayDate,
  detailsSlot,
  prevPhoto,
  nextPhoto,
}: PhotoDetailViewProps) {
  const title = photo.title || "Untitled Momented";
  const alt = getPhotoAlt(photo, "A Momented Photograph");
  const fileName = formatDownloadFilename(photo.title);
  const photoAspect =
    photo.width && photo.height ? photo.width / photo.height : 4 / 3;
  const photoAspectNum = Number(photoAspect.toFixed(4));
  return (
    <>
      <div className="mt-8 sm:mt-12 md:mt-14 flex items-center justify-between border-b border-line/60 pb-4">
        <Link
          href="/photos"
          className="group inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft
            size={13}
            className="transition-transform duration-150 group-hover:-translate-x-1"
            aria-hidden="true"
          />
          <span>All Photographs</span>
        </Link>
        {(prevPhoto || nextPhoto) && (
          <nav
            aria-label="Previous and next photographs"
            className="flex items-center gap-3 text-xs font-mono uppercase tracking-wider"
          >
            {prevPhoto ? (
              <Link
                href={`/photo/${prevPhoto.id}`}
                prefetch={true}
                title={`Previous: ${prevPhoto.title || "Photograph"} (←)`}
                className="group inline-flex items-center gap-1.5 text-muted hover:text-ink transition-colors"
              >
                <ArrowLeft
                  size={12}
                  className="transition-transform duration-150 group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Prev</span>
              </Link>
            ) : (
              <span className="text-line cursor-not-allowed select-none">
                Prev
              </span>
            )}
            <span className="text-line" aria-hidden="true">
              /
            </span>
            {nextPhoto ? (
              <Link
                href={`/photo/${nextPhoto.id}`}
                prefetch={true}
                title={`Next: ${nextPhoto.title || "Photograph"} (→)`}
                className="group inline-flex items-center gap-1.5 text-muted hover:text-ink transition-colors"
              >
                <span className="hidden sm:inline">Next</span>
                <ArrowRight
                  size={12}
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            ) : (
              <span className="text-line cursor-not-allowed select-none">
                Next
              </span>
            )}
          </nav>
        )}
      </div>
      <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start xl:gap-x-16 mt-6 md:mt-10">
        <figure className="min-w-0 lg:sticky lg:top-24">
          <PhotoStageLightbox
            title={title}
            maxWidthExpr={`min(100%, calc(min(78vh, calc(100vh - 10rem)) * ${photoAspectNum}))`}
            aspectRatio={photoAspectNum}
            prevHref={prevPhoto ? `/photo/${prevPhoto.id}` : undefined}
            nextHref={nextPhoto ? `/photo/${nextPhoto.id}` : undefined}
            fullscreenSrc={photo.cloudinary_url}
            fullscreenAlt={alt}
            description={photo.description}
            actions={
              <PhotoMediaActions
                photo={photo}
                fileName={fileName}
                shareTitle={title}
                variant="compact"
                downloadCount={photo.downloads || 0}
                shareCount={photo.shares || 0}
              />
            }
            footer={
              <p className="text-center text-xs text-muted">
                {displayDate}
                {photo.camera_model && ` · Shot on ${photo.camera_model}`}
                {` · by ${photo.artist || siteConfig.author.name}`}
              </p>
            }
          >
            <Image
              src={photo.cloudinary_url}
              alt={alt}
              fill
              sizes="(max-width: 1024px) 100vw, 750px"
              preload
              className="object-contain transition-transform duration-700 ease-editorial group-hover:scale-102"
            />
          </PhotoStageLightbox>
        </figure>
        <aside className="flex min-w-0 flex-col gap-8 sm:gap-10">
          <header className="border-b border-line/70 pb-6">
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.5rem] leading-[1.08] tracking-tight text-ink font-normal">
              {title}
            </h1>
            {photo.description ? (
              <p className="mt-3.5 max-w-xl whitespace-pre-wrap text-base leading-relaxed text-muted">
                {photo.description}
              </p>
            ) : (
              <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-muted">
                A public domain photograph documenting light and atmosphere,
                dedicated under Creative Commons CC0 1.0 Universal.
              </p>
            )}
            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-muted">
              <span>{displayDate}</span>
              {photo.camera_model && (
                <>
                  <span aria-hidden="true">—</span>
                  <span>Shot on {photo.camera_model}</span>
                </>
              )}
              <span aria-hidden="true">—</span>
              <span>by {photo.artist || siteConfig.author.name}</span>
            </p>
          </header>
          <section aria-label="Actions" className="flex flex-col gap-3">
            <PhotoMediaActions
              photo={photo}
              fileName={fileName}
              shareTitle={title}
              variant="stacked"
              downloadCount={photo.downloads || 0}
              shareCount={photo.shares || 0}
            />
          </section>
          {detailsSlot}
        </aside>
      </div>
    </>
  );
}
