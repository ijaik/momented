import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ExifSpecGrid, { hasPhotoExif } from "@/components/photos/ExifSpecGrid";
import JsonLd from "@/components/seo/JsonLd";
import SeriesCarousel from "@/components/series/SeriesCarousel";
import CoverCard from "@/components/ui/CoverCard";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import { siteConfig } from "@/config/site";
import { getAllIds, getPhotosStats, getSeriesById } from "@/lib/db/queries";
import { breadcrumbJsonLd, seriesPageJsonLd } from "@/lib/seo/jsonLd";
import { buildNotFoundMetadata, buildPageMetadata } from "@/lib/seo/metadata";
import { formatDisplayDate } from "@/lib/utils/dateUtils";
import { extractSortedSeriesPhotos } from "@/lib/utils/series";
import { isValidUUID } from "@/lib/utils/validation";
import type { PageProps, Photo, SeriesSlidePhoto } from "@/types";
export async function generateStaticParams(): Promise<{ id: string }[]> {
  const ids = await getAllIds("series");
  if (ids.length === 0) return [{ id: "_" }];
  return ids.map((id) => ({ id }));
}
export async function generateMetadata({
  params,
}: PageProps<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  if (!isValidUUID(id)) return buildNotFoundMetadata("Series Not Found");
  const { data: series } = await getSeriesById(id);
  if (!series) return buildNotFoundMetadata("Series Not Found");
  const title = series.title || "Series";
  const description =
    series.description ||
    `Explore "${title}" — a series on ${siteConfig.name}.`;
  const rawPhotos =
    (series.series_photos as unknown as {
      position: number;
      photos: Photo | null;
    }[]) || [];
  const firstPhoto = extractSortedSeriesPhotos(rawPhotos)[0];
  return buildPageMetadata({
    title,
    description,
    path: `/series/${id}`,
    imageUrl: firstPhoto?.cloudinary_url,
  });
}
interface RawSeriesPhotoJoin {
  position: number;
  photos: Photo | null;
}
async function SeriesDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidUUID(id)) notFound();
  const { data: series } = await getSeriesById(id);
  if (!series) notFound();
  const rawPhotos =
    (series.series_photos as unknown as RawSeriesPhotoJoin[]) || [];
  const basePhotos = extractSortedSeriesPhotos(rawPhotos);
  const statsMap = await getPhotosStats(basePhotos.map((photo) => photo.id));
  const sortedPhotos: SeriesSlidePhoto[] = basePhotos.map(
    (photo, position) => ({
      ...photo,
      position,
      downloads: statsMap[photo.id]?.downloads ?? 0,
      shares: statsMap[photo.id]?.shares ?? 0,
    }),
  );
  const url = `${siteConfig.url}/series/${id}`;
  const displayDate = formatDisplayDate(series.created_at);
  return (
    <>
      <JsonLd
        data={[
          seriesPageJsonLd(series, url, sortedPhotos),
          breadcrumbJsonLd([
            { name: "Series", url: `${siteConfig.url}/series` },
            { name: series.title, url },
          ]),
        ]}
      />
      {sortedPhotos.length > 0 ? (
        <>
          <SeriesCarousel
            seriesTitle={series.title}
            seriesDescription={series.description}
            photos={sortedPhotos}
            createdAt={displayDate}
            detailSlots={sortedPhotos.map((photo) => (
              <section key={photo.id} aria-label="Photograph exposure details">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="editorial-label text-muted font-medium">
                    Details
                  </h2>
                  {hasPhotoExif(photo) && (
                    <span className="text-[11px] font-mono uppercase tracking-wider text-muted font-medium">
                      EXIF recorded
                    </span>
                  )}
                </div>
                <ExifSpecGrid photo={photo} />
              </section>
            ))}
          />
          <div className="cv-section mt-16 border-t border-line/70 pt-12">
            <h2 className="font-serif text-2xl tracking-tight text-ink sm:text-3xl">
              Frames in this Series
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-muted">
              Individual photographs captured in this sequence.
            </p>
            <div className="mt-8 grid grid-cols-1 gap-7 sm:grid-cols-2 md:grid-cols-3">
              {sortedPhotos.map((photo, idx) => {
                const frameNum = String(idx + 1).padStart(2, "0");
                return (
                  <CoverCard
                    key={photo.id}
                    item={{
                      id: photo.id,
                      title: photo.title || `Frame ${frameNum}`,
                      description: photo.description,
                      cloudinary_url: photo.cloudinary_url,
                    }}
                    href={`/photo/${photo.id}`}
                    size="compact"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 420px"
                    meta={frameNum}
                  />
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <>
          <PageHeader
            badge="Series"
            backLink={{ href: "/series", label: "All Series" }}
            title={series.title}
            description={series.description}
            meta={`0 photographs • ${displayDate}`}
          />
          <EmptyState description="No photographs added to this series yet." />
        </>
      )}
    </>
  );
}
export default function SeriesDetailPage({
  params,
}: PageProps<{ id: string }>) {
  return (
    <Suspense fallback={<Skeleton variant="series" />}>
      <SeriesDetailContent params={params} />
    </Suspense>
  );
}
