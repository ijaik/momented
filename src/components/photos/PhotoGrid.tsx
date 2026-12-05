import PhotoCard from "@/components/photos/PhotoCard";
import EmptyState from "@/components/ui/EmptyState";
import type { Photo } from "@/types";

interface PhotoGridProps {
  photos: Photo[];
  emptyMessage?: string;
  prioritizeFirst?: boolean;
}
export default function PhotoGrid({
  photos,
  emptyMessage = "No photographs here yet.",
  prioritizeFirst = true,
}: PhotoGridProps) {
  if (!photos || photos.length === 0)
    return <EmptyState description={emptyMessage} />;
  return (
    <section aria-label="Photo gallery">
      <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:gap-8 [column-fill:balance]">
        {photos.map((photo, index) => (
          <div key={photo.id} className="mb-6 xl:mb-8 break-inside-avoid">
            <PhotoCard
              photo={photo}
              preload={prioritizeFirst && index === 0}
              fetchPriority={
                prioritizeFirst && index === 0 ? "high" : undefined
              }
              loading={
                prioritizeFirst && (index === 1 || index === 2)
                  ? "eager"
                  : undefined
              }
            />
          </div>
        ))}
      </div>
    </section>
  );
}
