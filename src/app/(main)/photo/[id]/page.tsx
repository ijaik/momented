import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ExifSpecGrid, { hasPhotoExif } from "@/components/photos/ExifSpecGrid";
import PhotoDetailView from "@/components/photos/PhotoDetailView";
import RelatedPhotos from "@/components/photos/RelatedPhotos";
import JsonLd from "@/components/seo/JsonLd";
import ReferenceRow, { type ReferenceLink } from "@/components/ui/ReferenceRow";
import Skeleton from "@/components/ui/Skeleton";
import { siteConfig } from "@/config/site";
import {
  getAdjacentPhotos,
  getAllIds,
  getPhotoById,
  getPhotoStats,
  getRelatedPhotos,
} from "@/lib/db/queries";
import {
  breadcrumbJsonLd,
  photographJsonLd,
  photoPageJsonLd,
} from "@/lib/seo/jsonLd";
import { buildNotFoundMetadata, buildPageMetadata } from "@/lib/seo/metadata";
import { formatDisplayDate, getPhotoDate } from "@/lib/utils/dateUtils";
import { isValidUUID } from "@/lib/utils/validation";
import type { PageProps, Photo } from "@/types";
export async function generateStaticParams(): Promise<{ id: string }[]> {
  const ids = await getAllIds("photos");
  if (ids.length === 0) return [{ id: "_" }];
  return ids.map((id) => ({ id }));
}
export async function generateMetadata({
  params,
}: PageProps<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  if (!isValidUUID(id)) return buildNotFoundMetadata("Photograph Not Found");
  const { data: photo } = await getPhotoById(id);
  if (!photo) return buildNotFoundMetadata("Photograph Not Found");
  const title = photo.title || "Untitled Momented";
  const displayDate = formatDisplayDate(photo.created_at, photo.taken_at);
  const exifParts = [
    photo.camera_model ? `shot on ${photo.camera_model}` : null,
    photo.focal_length || null,
    photo.aperture || null,
    photo.shutter_speed || null,
    photo.iso ? `ISO ${photo.iso}` : null,
  ].filter(Boolean);
  const contextParts = [
    ...(photo.collections?.map((c) => c.title) ?? []),
    ...(photo.rules?.map((r) => r.title) ?? []),
    ...(photo.series?.map((s) => s.title) ?? []),
  ];
  const exifSummary = exifParts.length > 0 ? ` (${exifParts.join(", ")})` : "";
  const contextSummary =
    contextParts.length > 0 ? ` Featured in ${contextParts.join(", ")}.` : "";
  const description = photo.description
    ? `${title} — ${photo.description}.${exifSummary ? ` Captured${exifSummary}.` : ""}${contextSummary}`.replace(
        /\.\./g,
        ".",
      )
    : `"${title}" — a public domain (CC0) photograph by ${photo.artist || siteConfig.author.name}${displayDate !== "Unknown date" ? ` (${displayDate})` : ""}${exifSummary}.${contextSummary}`;
  return buildPageMetadata({
    title,
    description,
    path: `/photo/${id}`,
    imageUrl: photo.cloudinary_url,
  });
}
async function PhotoDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidUUID(id)) notFound();
  const { data: photo } = await getPhotoById(id);
  if (!photo) notFound();
  const typedPhoto: Photo = photo;
  const displayDate = formatDisplayDate(
    typedPhoto.created_at,
    typedPhoto.taken_at,
  );
  const calendarCollections = typedPhoto.calendars || [];
  const standardCollections = typedPhoto.collections || [];
  const ruleCollections = typedPhoto.rules || [];
  const seriesList = typedPhoto.series || [];
  const title = typedPhoto.title || "Untitled Momented";
  const monthIndex =
    calendarCollections[0]?.id !== undefined
      ? Number(calendarCollections[0].id)
      : typedPhoto.taken_at || typedPhoto.created_at
        ? getPhotoDate(typedPhoto).month
        : null;
  const [relatedPhotos, adjacent, stats] = await Promise.all([
    getRelatedPhotos({
      photoId: typedPhoto.id,
      collectionId: standardCollections[0]?.id,
      ruleId: ruleCollections[0]?.id,
      seriesId: seriesList[0]?.id,
      monthIndex,
    }),
    getAdjacentPhotos(typedPhoto.id, typedPhoto.created_at ?? null),
    getPhotoStats(typedPhoto.id),
  ]);
  const photoWithStats: Photo = {
    ...typedPhoto,
    downloads: stats.downloads,
    shares: stats.shares,
  };
  const references: ReferenceLink[] = [
    ...standardCollections.map((c) => ({
      id: c.id,
      title: c.title,
      href: `/collections/${c.id}`,
      kind: "Collection" as const,
    })),
    ...ruleCollections.map((r) => ({
      id: r.id,
      title: r.title,
      href: `/collections/rules/${r.id}`,
      kind: "Rule" as const,
    })),
    ...calendarCollections.map((c) => ({
      id: c.id,
      title: c.title,
      href: `/collections/calendar/${c.id}`,
      kind: "Month" as const,
    })),
    ...seriesList.map((s) => ({
      id: s.id,
      title: s.title,
      href: `/series/${s.id}`,
      kind: "Series" as const,
    })),
  ];
  const detailsSlot = (
    <>
      <section aria-label="Photograph exposure details">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="editorial-label text-muted font-medium">Details</h2>
          {hasPhotoExif(typedPhoto) && (
            <span className="text-[11px] font-mono uppercase tracking-wider text-muted font-medium">
              EXIF recorded
            </span>
          )}
        </div>
        <ExifSpecGrid photo={typedPhoto} />
      </section>
      {references.length > 0 && (
        <section aria-label="Related collections">
          <h2 className="mb-2 editorial-label text-muted font-medium">
            Part of
          </h2>
          <ul className="divide-y divide-line/60 border-y border-line/60">
            {references.map((ref) => (
              <ReferenceRow key={`${ref.kind}-${ref.id}`} link={ref} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
  return (
    <>
      <JsonLd
        data={[
          photoPageJsonLd(typedPhoto),
          photographJsonLd(typedPhoto),
          breadcrumbJsonLd([
            {
              name: "Photographs",
              url: `${siteConfig.url}/photos`,
            },
            ...(standardCollections[0]
              ? [
                  {
                    name: standardCollections[0].title,
                    url: `${siteConfig.url}/collections/${standardCollections[0].id}`,
                  },
                ]
              : []),
            {
              name: title,
              url: `${siteConfig.url}/photo/${typedPhoto.id}`,
            },
          ]),
        ]}
      />
      <PhotoDetailView
        photo={photoWithStats}
        displayDate={displayDate}
        detailsSlot={detailsSlot}
        prevPhoto={adjacent.prev}
        nextPhoto={adjacent.next}
      />
      {relatedPhotos && relatedPhotos.length > 0 && (
        <RelatedPhotos photos={relatedPhotos} />
      )}
    </>
  );
}
export default function PhotoDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton variant="photo" />}>
      <PhotoDetailContent params={params} />
    </Suspense>
  );
}
