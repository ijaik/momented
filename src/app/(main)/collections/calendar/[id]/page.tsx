import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CalendarMonthView, {
  type CalendarTabItem,
} from "@/components/collections/CalendarMonthView";
import PhotoGrid from "@/components/photos/PhotoGrid";
import JsonLd from "@/components/seo/JsonLd";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import Skeleton from "@/components/ui/Skeleton";
import { siteConfig } from "@/config/site";
import {
  getCalendarMonthById,
  getPhotosForCalendarMonth,
} from "@/lib/db/queries";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/seo/jsonLd";
import { buildNotFoundMetadata, buildPageMetadata } from "@/lib/seo/metadata";
import { getPhotoDate, isPhotoUndated } from "@/lib/utils/dateUtils";
import type { PageProps, Photo } from "@/types";
export function generateStaticParams(): { id: string }[] {
  return Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1) }));
}
export async function generateMetadata({
  params,
}: PageProps<{ id: string }>): Promise<Metadata> {
  const { id } = await params;
  const monthIndex = parseInt(id, 10);
  if (Number.isNaN(monthIndex) || monthIndex < 1 || monthIndex > 12)
    return buildNotFoundMetadata("Month Not Found");
  const [{ data: collection }, { data: photos }] = await Promise.all([
    getCalendarMonthById(monthIndex),
    getPhotosForCalendarMonth(monthIndex),
  ]);
  if (!collection) return buildNotFoundMetadata("Month Not Found");
  const monthName = collection.title || `Month ${monthIndex}`;
  const description =
    collection.description ||
    `Photographs taken in ${monthName} on ${siteConfig.name}.`;
  return buildPageMetadata({
    title: monthName,
    description,
    path: `/collections/calendar/${id}`,
    imageUrl: photos?.[0]?.cloudinary_url,
    noIndex: (photos?.length ?? 0) === 0,
  });
}
async function CalendarMonthContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const monthIndex = parseInt(id, 10);
  if (Number.isNaN(monthIndex) || monthIndex < 1 || monthIndex > 12) notFound();
  const [{ data: collection }, { data: rawPhotos }] = await Promise.all([
    getCalendarMonthById(monthIndex),
    getPhotosForCalendarMonth(monthIndex),
  ]);
  const monthPhotos = rawPhotos ?? [];
  if (!collection) notFound();
  const groupedByYear = new Map<number, Photo[]>();
  const undatedPhotos: Photo[] = [];
  for (const photo of monthPhotos) {
    if (isPhotoUndated(photo)) {
      undatedPhotos.push(photo);
      continue;
    }
    const { year } = getPhotoDate(photo);
    const yearPhotos = groupedByYear.get(year);
    if (yearPhotos) yearPhotos.push(photo);
    else groupedByYear.set(year, [photo]);
  }
  const structuredYears = Array.from(groupedByYear.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([year, photos]) => ({ year, photos }));
  const totalCount =
    structuredYears.reduce((sum, g) => sum + g.photos.length, 0) +
    undatedPhotos.length;
  const hasMultipleCategories =
    (structuredYears.length > 0 && undatedPhotos.length > 0) ||
    structuredYears.length > 1;
  const renderYearSection = (
    year: number,
    photos: Photo[],
    prioritizeFirst = false,
  ) => (
    <section key={year}>
      <h2 className="mb-8 border-b border-line/70 pb-3.5 editorial-label text-muted font-medium">
        {year} — {photos.length}{" "}
        {photos.length === 1 ? "photograph" : "photographs"}
      </h2>
      <PhotoGrid photos={photos} prioritizeFirst={prioritizeFirst} />
    </section>
  );
  const renderUndatedArchiveBanner = (showNote: boolean) => (
    <div
      className={
        showNote
          ? "mb-8 rounded-lg border border-line bg-surface/80 p-4 sm:p-5 shadow-xs backdrop-blur-xs"
          : "mb-8 flex flex-col gap-1.5 border-b border-line/70 pb-3.5 sm:flex-row sm:items-baseline sm:justify-between"
      }
    >
      {showNote ? (
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h2 className="text-base font-serif text-ink flex items-center gap-2">
              <span>Undated Archive</span>
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-muted">
              These photographs don&apos;t have EXIF capture timestamps
              preserved, so they couldn&apos;t be placed into a specific year.
            </p>
          </div>
          <span className="shrink-0 text-xs font-medium tabular-nums text-muted self-start sm:self-auto">
            {undatedPhotos.length}{" "}
            {undatedPhotos.length === 1 ? "photograph" : "photographs"}
          </span>
        </div>
      ) : (
        <>
          <h2 className="editorial-label text-ink font-medium flex items-center gap-2">
            <span>Undated Archive</span>
            <span className="text-muted">—</span>
            <span className="text-muted font-normal">
              {undatedPhotos.length}{" "}
              {undatedPhotos.length === 1 ? "photograph" : "photographs"}
            </span>
          </h2>
          <span className="editorial-label text-muted/80">
            EXIF capture date unavailable
          </span>
        </>
      )}
    </div>
  );
  const allPanel = (
    <div className="flex flex-col gap-16 sm:gap-24">
      {structuredYears.map(({ year, photos }, yearIndex) =>
        renderYearSection(year, photos, yearIndex === 0),
      )}
      {undatedPhotos.length > 0 && (
        <section key="undated-section">
          {renderUndatedArchiveBanner(false)}
          <PhotoGrid
            photos={undatedPhotos}
            prioritizeFirst={structuredYears.length === 0}
          />
        </section>
      )}
    </div>
  );
  const tabs: CalendarTabItem[] = hasMultipleCategories
    ? [
        {
          key: "all",
          label: "All",
          count: totalCount,
          panel: allPanel,
        },
        ...structuredYears.map(({ year, photos }) => ({
          key: String(year),
          label: String(year),
          count: photos.length,
          panel: renderYearSection(year, photos),
        })),
        ...(undatedPhotos.length > 0
          ? [
              {
                key: "lost",
                label: "Undated",
                count: undatedPhotos.length,
                panel: (
                  <section key="undated-tab">
                    {renderUndatedArchiveBanner(true)}
                    <PhotoGrid photos={undatedPhotos} />
                  </section>
                ),
              },
            ]
          : []),
      ]
    : [];
  const url = `${siteConfig.url}/collections/calendar/${id}`;
  return (
    <>
      <JsonLd
        data={[
          collectionPageJsonLd(
            collection,
            url,
            monthPhotos[0]?.cloudinary_url,
            monthPhotos,
          ),
          breadcrumbJsonLd([
            { name: "Collections", url: `${siteConfig.url}/collections` },
            {
              name: "Calendar Collections",
              url: `${siteConfig.url}/collections/calendar`,
            },
            { name: collection.title, url },
          ]),
        ]}
      />
      <PageHeader
        badge="Photographs by Month"
        backLink={{ href: "/collections/calendar", label: "Calendar" }}
        title={collection.title}
        description={collection.description}
        meta={
          monthPhotos.length === 0
            ? undefined
            : `${monthPhotos.length} ${monthPhotos.length === 1 ? "photograph" : "photographs"}`
        }
      />
      {structuredYears.length > 0 || undatedPhotos.length > 0 ? (
        hasMultipleCategories ? (
          <CalendarMonthView
            collectionTitle={collection.title}
            tabs={tabs}
            defaultTab={
              structuredYears.length === 0 && undatedPhotos.length > 0
                ? "lost"
                : "all"
            }
          />
        ) : (
          allPanel
        )
      ) : (
        <EmptyState
          description={`No photographs were taken in ${collection.title.toLowerCase()} yet.`}
          className="pt-6"
        />
      )}
    </>
  );
}
export default function CalendarMonthPage({
  params,
}: PageProps<{ id: string }>) {
  return (
    <Suspense fallback={<Skeleton variant="calendar" />}>
      <CalendarMonthContent params={params} />
    </Suspense>
  );
}
