import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import PhotoMediaActions from "@/components/photos/PhotoMediaActions";
import SeriesCarouselClient, {
  type SeriesCarouselFrame,
} from "@/components/series/SeriesCarouselClient";
import { siteConfig } from "@/config/site";
import { formatDownloadFilename } from "@/lib/cloudinary/cloudinaryUtils";
import { formatDisplayDate } from "@/lib/utils/dateUtils";
import { getPhotoAlt } from "@/lib/utils/photo";
import type { SeriesSlidePhoto } from "@/types";

interface SeriesCarouselProps {
  seriesTitle: string;
  seriesDescription?: string | null;
  photos: SeriesSlidePhoto[];
  createdAt: string;
  detailSlots: ReactNode[];
}
const PHOTO_PAGE_LINK_CLASS =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-all duration-100 hover:bg-soft hover:border-ink/20 active:scale-98 cursor-pointer";
export default function SeriesCarousel({
  seriesTitle,
  seriesDescription,
  photos,
  createdAt,
  detailSlots,
}: SeriesCarouselProps) {
  const totalSlides = photos.length;
  const totalCountLabel = String(totalSlides).padStart(2, "0");
  const backLink = (
    <Link
      href="/series"
      className="group inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted transition-colors hover:text-ink"
    >
      <ArrowLeft
        size={13}
        className="transition-transform duration-150 group-hover:-translate-x-1"
        aria-hidden="true"
      />
      <span>All Series</span>
    </Link>
  );
  const seriesHeader = (
    <header className="border-b border-line/70 pb-6">
      <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="h-px w-5 bg-ink/70" aria-hidden="true" />
        <span className="editorial-label text-ink font-medium">Series</span>
        <span className="editorial-label text-muted/90 tabular-nums">
          · {totalSlides} {totalSlides === 1 ? "photograph" : "photographs"} ·{" "}
          {createdAt}
        </span>
      </div>
      <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.5rem] leading-[1.08] tracking-tight text-ink font-normal">
        {seriesTitle}
      </h1>
      {seriesDescription && (
        <p className="mt-3.5 max-w-xl whitespace-pre-wrap text-base leading-relaxed text-muted">
          {seriesDescription}
        </p>
      )}
    </header>
  );
  const frames: SeriesCarouselFrame[] = photos.map((photo, index) => {
    const aspect =
      photo.width && photo.height ? photo.width / photo.height : 4 / 3;
    const aspectNum = Number(aspect.toFixed(4));
    const frameNumberLabel = String(index + 1).padStart(2, "0");
    const slideAlt = getPhotoAlt(
      photo,
      photo.title || `Frame ${frameNumberLabel}`,
    );
    const frameHeading = photo.title || `Frame ${frameNumberLabel}`;
    const displayDate = formatDisplayDate(photo.created_at, photo.taken_at);
    const fileName = formatDownloadFilename(
      photo.title || seriesTitle,
      `-frame-${index + 1}`,
    );
    const shareTitle = photo.title
      ? `${photo.title} — ${seriesTitle}`
      : `${seriesTitle} — Frame ${index + 1}`;
    const artist = photo.artist || siteConfig.author.name;
    return {
      id: photo.id,
      aspect,
      aspectNum,
      maxPixelWidth: Math.round(680 * aspect),
      mobileMaxPixelWidth: Math.round(440 * aspectNum),
      slide: (
        <div
          key={photo.id}
          className="relative flex h-full w-full flex-none items-center justify-center select-none"
        >
          <div className="relative h-full w-full pointer-events-none select-none">
            <Image
              src={photo.cloudinary_url}
              alt={slideAlt}
              fill
              preload={index === 0}
              loading={index === 1 ? "eager" : undefined}
              sizes="(max-width: 1024px) 100vw, 750px"
              className="object-contain pointer-events-none select-none"
              draggable={false}
            />
          </div>
        </div>
      ),
      fullscreenSlide: (
        <div
          key={`max-${photo.id}`}
          className="relative flex h-full w-full flex-none items-center justify-center select-none p-1 sm:p-4"
        >
          <div className="relative h-full w-full pointer-events-none select-none">
            <Image
              src={photo.cloudinary_url}
              alt={slideAlt}
              fill
              sizes="100vw"
              className="object-contain pointer-events-none select-none"
              draggable={false}
            />
          </div>
        </div>
      ),
      header: (
        <div className="flex flex-col gap-2">
          {totalSlides > 1 && (
            <span className="editorial-label text-muted/90 tabular-nums">
              Frame {frameNumberLabel} of {totalCountLabel}
            </span>
          )}
          <h2 className="font-serif text-2xl tracking-tight text-ink font-normal">
            {frameHeading}
          </h2>
          {photo.description && (
            <p className="max-w-xl whitespace-pre-wrap text-sm leading-relaxed text-muted">
              {photo.description}
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-muted">
            <span>{displayDate}</span>
            {photo.camera_model && (
              <>
                <span aria-hidden="true">—</span>
                <span>Shot on {photo.camera_model}</span>
              </>
            )}
            <span aria-hidden="true">—</span>
            <span>by {artist}</span>
          </p>
        </div>
      ),
      actions: (
        <PhotoMediaActions
          key={photo.id}
          photo={photo}
          fileName={fileName}
          shareTitle={shareTitle}
          variant="stacked"
          downloadCount={photo.downloads ?? 0}
          shareCount={photo.shares ?? 0}
        />
      ),
      fullscreenActions: (
        <PhotoMediaActions
          key={`max-${photo.id}`}
          photo={photo}
          fileName={fileName}
          shareTitle={shareTitle}
        />
      ),
      fullscreenCaption: (
        <div className="min-w-0">
          <p className="truncate font-serif text-base text-ink">
            {frameHeading}
          </p>
          {photo.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-muted">
              {photo.description}
            </p>
          )}
        </div>
      ),
      photoPageLink: (
        <Link href={`/photo/${photo.id}`} className={PHOTO_PAGE_LINK_CLASS}>
          <ArrowUpRight
            size={15}
            aria-hidden="true"
            className="shrink-0 text-muted"
          />
          <span className="truncate">Photo Page</span>
        </Link>
      ),
      details: detailSlots[index],
    };
  });
  return (
    <SeriesCarouselClient
      seriesTitle={seriesTitle}
      createdAt={createdAt}
      backLink={backLink}
      seriesHeader={seriesHeader}
      frames={frames}
    />
  );
}
