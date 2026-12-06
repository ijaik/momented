import "server-only";
import { revalidateTag, updateTag } from "next/cache";
export const CACHE_TAGS = {
  photos: "photos",
  photosIds: "photos-ids",
  collections: "collections",
  collectionsIds: "collections-ids",
  rules: "rules",
  ruleCollectionsIds: "rule_collections-ids",
  calendar: "calendar",
  calendarCollectionsIds: "calendar_collections-ids",
  series: "series",
  seriesIds: "series-ids",
} as const;
function invalidateAssignedPhotoTags(photoIds?: string[]) {
  if (!photoIds?.length) return;
  for (const photoId of photoIds) updateTag(`photo-${photoId}`);
}
export function revalidatePhotoStats(id: string) {
  revalidateTag(`photo-stats-${id}`, "max");
}
export function revalidatePhotos(id?: string) {
  updateTag(CACHE_TAGS.photos);
  updateTag(CACHE_TAGS.photosIds);
  if (id) {
    updateTag(`photo-${id}`);
    revalidateTag(`photo-stats-${id}`, "max");
  }
}
export function revalidateCollections(id?: string, photoIds?: string[]) {
  updateTag(CACHE_TAGS.collections);
  updateTag(CACHE_TAGS.collectionsIds);
  if (id) updateTag(`collection-${id}`);
  invalidateAssignedPhotoTags(photoIds);
}
export function revalidateRules(id?: string, photoIds?: string[]) {
  updateTag(CACHE_TAGS.rules);
  updateTag(CACHE_TAGS.ruleCollectionsIds);
  if (id) updateTag(`rule-${id}`);
  invalidateAssignedPhotoTags(photoIds);
}
export function revalidateCalendar(id?: number, photoIds?: string[]) {
  updateTag(CACHE_TAGS.calendar);
  updateTag(CACHE_TAGS.calendarCollectionsIds);
  if (id) updateTag(`calendar-${id}`);
  invalidateAssignedPhotoTags(photoIds);
}
export function revalidateSeries(id?: string, photoIds?: string[]) {
  updateTag(CACHE_TAGS.series);
  updateTag(CACHE_TAGS.seriesIds);
  if (id) updateTag(`series-${id}`);
  invalidateAssignedPhotoTags(photoIds);
}
