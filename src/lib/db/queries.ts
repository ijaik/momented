import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/db/supabase";
import { formatTimestampForPostgrest } from "@/lib/utils/dateUtils";
import { extractSortedSeriesPhotos } from "@/lib/utils/series";
import { isValidUUID } from "@/lib/utils/validation";
import type { Photo } from "@/types";

function throwIfUnexpectedDbError(
  error: { code?: string; message: string } | null,
  context: string,
): void {
  if (!error) return;
  if (error.code === "PGRST116") return;
  throw new Error(`Database error in ${context}: ${error.message}`);
}
const PHOTO_CARD_COLUMNS =
  "id, title, description, cloudinary_url, width, height, camera_make, camera_model, taken_at";
type IdTable =
  | "photos"
  | "collections"
  | "rule_collections"
  | "calendar_collections"
  | "series";
type PhotoJunction =
  | {
      table: "photo_collections";
      column: "collection_id";
    }
  | {
      table: "photo_rule_collections";
      column: "rule_id";
    }
  | {
      table: "photo_calendar_collections";
      column: "calendar_id";
    };
const COLLECTION_JUNCTION: PhotoJunction = {
  table: "photo_collections",
  column: "collection_id",
};
const RULE_JUNCTION: PhotoJunction = {
  table: "photo_rule_collections",
  column: "rule_id",
};
const CALENDAR_JUNCTION: PhotoJunction = {
  table: "photo_calendar_collections",
  column: "calendar_id",
};
export async function getAllIds(table: IdTable): Promise<string[]> {
  "use cache";
  cacheTag(`${table}-ids`);
  cacheLife("weeks");
  const { data, error } = await supabase.from(table).select("id");
  if (error) {
    throwIfUnexpectedDbError(error, `getAllIds(${table})`);
    return [];
  }
  return (data ?? []).map((row) => String(row.id));
}
export async function getSitemapPhotos(): Promise<
  { id: string; created_at: string | null; cloudinary_url?: string | null }[]
> {
  "use cache";
  cacheTag("photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select("id, created_at, cloudinary_url")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  throwIfUnexpectedDbError(error, "getSitemapPhotos");
  return (data ?? []) as {
    id: string;
    created_at: string | null;
    cloudinary_url?: string | null;
  }[];
}
export type ApiPhoto = Pick<
  Photo,
  | "id"
  | "title"
  | "description"
  | "cloudinary_url"
  | "cloudinary_public_id"
  | "width"
  | "height"
  | "camera_make"
  | "camera_model"
  | "focal_length"
  | "aperture"
  | "shutter_speed"
  | "iso"
  | "artist"
  | "taken_at"
  | "created_at"
>;
export async function getPublicApiPhotosPool(): Promise<ApiPhoto[]> {
  "use cache";
  cacheTag("api-photos", "photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select(
      "id, title, description, cloudinary_url, cloudinary_public_id, width, height, camera_make, camera_model, focal_length, aperture, shutter_speed, iso, artist, taken_at, created_at",
    );
  throwIfUnexpectedDbError(error, "getPublicApiPhotosPool");
  return (data ?? []) as ApiPhoto[];
}
export async function getAllPhotos() {
  "use cache";
  cacheTag("photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select(`${PHOTO_CARD_COLUMNS}, created_at`)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  throwIfUnexpectedDbError(error, "getAllPhotos");
  return { data: (data ?? []) as Photo[], error: error?.message ?? null };
}
export async function getWalkPhotos(): Promise<Photo[]> {
  "use cache";
  cacheTag("photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select(
      "id, title, description, cloudinary_url, width, height, taken_at, created_at",
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  throwIfUnexpectedDbError(error, "getWalkPhotos");
  return (data ?? []) as Photo[];
}
export interface HomeFeaturedEntity {
  id: string;
  title: string;
  description: string | null;
  cover_photo_id?: string | null;
  cloudinary_url?: string;
  photoCount: number;
}
export interface HomeEditorialData {
  heroPhoto: Photo | null;
  recentPhotos: Photo[];
  totalPhotos: number;
  featuredSeries: {
    id: string;
    title: string;
    description: string | null;
    photos: {
      id: string;
      title: string | null;
      cloudinary_url: string;
      width: number;
      height: number;
    }[];
  } | null;
  featuredCollection: HomeFeaturedEntity | null;
  featuredRule: HomeFeaturedEntity | null;
  featuredCalendar: (Omit<HomeFeaturedEntity, "id"> & { id: number }) | null;
}
async function resolveFeaturedCoverUrl(
  photoIds: string[],
  coverPhotoId: string | null,
  orderByTakenAt: boolean,
): Promise<string | undefined> {
  if (photoIds.length === 0) return undefined;
  const targetId =
    coverPhotoId && photoIds.includes(coverPhotoId)
      ? coverPhotoId
      : orderByTakenAt
        ? null
        : photoIds[0];
  const baseQuery = supabase.from("photos").select("cloudinary_url");
  const { data } = await (targetId
    ? baseQuery.eq("id", targetId)
    : baseQuery
        .in("id", photoIds)
        .order("taken_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(1)
  ).maybeSingle();
  return data?.cloudinary_url ?? undefined;
}
async function getFeaturedCollection(
  table: "collections" | "rule_collections",
  junctionTable: "photo_collections" | "photo_rule_collections",
): Promise<HomeFeaturedEntity | null> {
  const { data, error } = await supabase
    .from(table)
    .select(
      `id, title, description, cover_photo_id, photos!${junctionTable}(id)`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  throwIfUnexpectedDbError(error, `getFeaturedCollection(${table})`);
  const rows = (data ?? []) as unknown as {
    id: string;
    title: string;
    description: string | null;
    cover_photo_id: string | null;
    photos?: { id: string }[];
  }[];
  const picked =
    rows.find((r) => Array.isArray(r.photos) && r.photos.length > 0) ??
    rows[0] ??
    null;
  if (!picked) return null;
  const photoIds = (picked.photos ?? []).map((p) => p.id);
  const cloudinary_url = await resolveFeaturedCoverUrl(
    photoIds,
    picked.cover_photo_id,
    false,
  );
  return {
    id: picked.id,
    title: picked.title,
    description: picked.description,
    cover_photo_id: picked.cover_photo_id,
    cloudinary_url,
    photoCount: photoIds.length,
  };
}
async function getFeaturedCalendar(): Promise<
  HomeEditorialData["featuredCalendar"]
> {
  const { data, error } = await supabase
    .from("calendar_collections")
    .select(
      "id, title, description, cover_photo_id, photos!photo_calendar_collections(id)",
    )
    .order("id", { ascending: true });
  throwIfUnexpectedDbError(error, "getFeaturedCalendar");
  const calendars = (data ?? []) as unknown as {
    id: number;
    title: string;
    description: string | null;
    cover_photo_id: string | null;
    photos?: { id: string }[];
  }[];
  const currentMonthId = new Date().getUTCMonth() + 1;
  const activeCalendars = calendars.filter(
    (c) => Array.isArray(c.photos) && c.photos.length > 0,
  );
  const picked =
    activeCalendars.find((c) => c.id === currentMonthId) ??
    activeCalendars[0] ??
    calendars[0] ??
    null;
  if (!picked) return null;
  const photoIds = (picked.photos ?? []).map((p) => p.id);
  const cloudinary_url = await resolveFeaturedCoverUrl(
    photoIds,
    picked.cover_photo_id,
    true,
  );
  return {
    id: picked.id,
    title: picked.title,
    description: picked.description,
    cover_photo_id: picked.cover_photo_id,
    cloudinary_url,
    photoCount: photoIds.length,
  };
}
export async function getHomeEditorialData(): Promise<HomeEditorialData> {
  "use cache";
  cacheTag("photos", "series", "collections", "rules", "calendar");
  cacheLife("days");
  const [
    photosRes,
    countRes,
    seriesRes,
    featuredCollection,
    featuredRule,
    featuredCalendar,
  ] = await Promise.all([
    supabase
      .from("photos")
      .select(`${PHOTO_CARD_COLUMNS}, focal_length, aperture, created_at`)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(13),
    supabase.from("photos").select("id", { count: "exact", head: true }),
    getSeriesList(1),
    getFeaturedCollection("collections", "photo_collections"),
    getFeaturedCollection("rule_collections", "photo_rule_collections"),
    getFeaturedCalendar(),
  ]);
  throwIfUnexpectedDbError(photosRes.error, "getHomeEditorialData(photos)");
  throwIfUnexpectedDbError(countRes.error, "getHomeEditorialData(count)");
  const allPhotos = (photosRes.data ?? []) as Photo[];
  const heroPhoto = allPhotos[0] ?? null;
  const recentPhotos = allPhotos.slice(1, 13);
  const totalPhotos = countRes.count ?? allPhotos.length;
  const rawLatestSeries = seriesRes.data?.[0] ?? null;
  const featuredSeries = rawLatestSeries
    ? {
        id: rawLatestSeries.id,
        title: rawLatestSeries.title,
        description: rawLatestSeries.description,
        photos: extractSortedSeriesPhotos(rawLatestSeries.series_photos),
      }
    : null;
  return {
    heroPhoto,
    recentPhotos,
    totalPhotos,
    featuredSeries,
    featuredCollection,
    featuredRule,
    featuredCalendar,
  };
}
export async function getPhotoStats(
  id: string,
): Promise<{ downloads: number; shares: number }> {
  "use cache";
  cacheTag(`photo-stats-${id}`);
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select("downloads, shares")
    .eq("id", id)
    .maybeSingle();
  throwIfUnexpectedDbError(error, `getPhotoStats(${id})`);
  return {
    downloads: data?.downloads ?? 0,
    shares: data?.shares ?? 0,
  };
}
export async function getPhotosStats(
  ids: string[],
): Promise<Record<string, { downloads: number; shares: number }>> {
  "use cache";
  if (ids.length === 0) return {};
  const uniqueIds = [...new Set(ids)].sort();
  cacheTag(...uniqueIds.map((id) => `photo-stats-${id}`));
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select("id, downloads, shares")
    .in("id", uniqueIds);
  throwIfUnexpectedDbError(error, "getPhotosStats");
  const stats: Record<string, { downloads: number; shares: number }> = {};
  for (const row of data ?? []) {
    stats[row.id] = {
      downloads: row.downloads ?? 0,
      shares: row.shares ?? 0,
    };
  }
  return stats;
}
export async function getPhotoById(id: string) {
  "use cache";
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("photos")
    .select(
      "id, title, description, cloudinary_url, cloudinary_public_id, width, height, camera_make, camera_model, focal_length, aperture, shutter_speed, iso, artist, taken_at, created_at, collections!photo_collections(id, title), rules:rule_collections!photo_rule_collections(id, title), calendars:calendar_collections!photo_calendar_collections(id, title), series:series!series_photos(id, title)",
    )
    .eq("id", id)
    .single();
  const relatedTags = [
    ...(data?.collections?.map((c) => `collection-${c.id}`) ?? []),
    ...(data?.rules?.map((r) => `rule-${r.id}`) ?? []),
    ...(data?.calendars?.map((c) => `calendar-${c.id}`) ?? []),
    ...(data?.series?.map((s) => `series-${s.id}`) ?? []),
  ];
  cacheTag(`photo-${id}`, ...relatedTags);
  throwIfUnexpectedDbError(error, `getPhotoById(${id})`);
  return { data: data ?? null, error: error?.message ?? null };
}
export async function getAdjacentPhotos(
  photoId: string,
  createdAt: string | null | undefined,
): Promise<{
  prev: { id: string; title: string | null } | null;
  next: { id: string; title: string | null } | null;
}> {
  "use cache";
  cacheTag(`photo-${photoId}-adjacent`, "photos");
  cacheLife("weeks");
  const filterTs = formatTimestampForPostgrest(createdAt);
  if (!filterTs || !isValidUUID(photoId)) return { prev: null, next: null };
  const prevPromise = supabase
    .from("photos")
    .select("id, title")
    .neq("id", photoId)
    .or(
      `created_at.gt.${filterTs},and(created_at.eq.${filterTs},id.gt.${photoId})`,
    )
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();
  const nextPromise = supabase
    .from("photos")
    .select("id, title")
    .neq("id", photoId)
    .or(
      `created_at.lt.${filterTs},and(created_at.eq.${filterTs},id.lt.${photoId})`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  const [prevRes, nextRes] = await Promise.all([prevPromise, nextPromise]);
  throwIfUnexpectedDbError(
    prevRes.error,
    `getAdjacentPhotos(${photoId}, prev)`,
  );
  throwIfUnexpectedDbError(
    nextRes.error,
    `getAdjacentPhotos(${photoId}, next)`,
  );
  return {
    prev: prevRes.data ?? null,
    next: nextRes.data ?? null,
  };
}
async function getPhotosForEntity(
  junction: PhotoJunction,
  entityId: string | number,
  ascending = false,
  tag = "collections",
  entityTag = `${tag}-${entityId}`,
  limit?: number,
): Promise<{ data: Photo[]; error: string | null }> {
  "use cache";
  cacheTag("photos", tag, entityTag);
  cacheLife("weeks");
  let query = supabase
    .from("photos")
    .select(`${PHOTO_CARD_COLUMNS}, ${junction.table}!inner()`)
    .eq(`${junction.table}.${junction.column}`, entityId)
    .order("created_at", { ascending })
    .order("id", { ascending });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  throwIfUnexpectedDbError(error, `getPhotosForEntity(${junction.table})`);
  return {
    data: (data ?? []) as unknown as Photo[],
    error: error?.message ?? null,
  };
}
export function getPhotosForCollection(collectionId: string, limit?: number) {
  return getPhotosForEntity(
    COLLECTION_JUNCTION,
    collectionId,
    false,
    "collections",
    `collection-${collectionId}`,
    limit,
  );
}
export function getPhotosForRule(ruleId: string, limit?: number) {
  return getPhotosForEntity(
    RULE_JUNCTION,
    ruleId,
    false,
    "rules",
    `rule-${ruleId}`,
    limit,
  );
}
export async function getRelatedPhotos({
  photoId,
  collectionId,
  ruleId,
  seriesId,
  monthIndex,
}: {
  photoId: string;
  collectionId?: string | null;
  ruleId?: string | null;
  seriesId?: string | null;
  monthIndex?: number | null;
}): Promise<Photo[]> {
  "use cache";
  const validMonth =
    monthIndex !== null &&
    monthIndex !== undefined &&
    monthIndex >= 1 &&
    monthIndex <= 12
      ? monthIndex
      : null;
  const tags: string[] = ["photos"];
  if (collectionId) tags.push(`collection-${collectionId}`);
  if (ruleId) tags.push(`rule-${ruleId}`);
  if (seriesId) tags.push(`series-${seriesId}`);
  if (validMonth) tags.push(`calendar-${validMonth}`);
  cacheTag(...tags);
  cacheLife("weeks");
  const [colRes, seriesRes, ruleRes, calRes] = await Promise.all([
    collectionId
      ? getPhotosForCollection(collectionId, 4)
      : Promise.resolve(null),
    seriesId
      ? supabase
          .from("series_photos")
          .select(`position, photos(${PHOTO_CARD_COLUMNS})`)
          .eq("series_id", seriesId)
          .order("position", { ascending: true })
          .limit(4)
      : Promise.resolve(null),
    ruleId ? getPhotosForRule(ruleId, 4) : Promise.resolve(null),
    validMonth
      ? getPhotosForCalendarMonth(validMonth, 4)
      : Promise.resolve(null),
  ]);
  const relatedMap = new Map<string, Photo>();
  const addPhotos = (pool: Photo[]) => {
    for (const p of pool) {
      if (p.id !== photoId && !relatedMap.has(p.id)) {
        relatedMap.set(p.id, p);
        if (relatedMap.size >= 3) return true;
      }
    }
    return false;
  };
  const pools: Photo[][] = [
    colRes?.data ?? [],
    extractSortedSeriesPhotos(
      seriesRes?.data as unknown as
        | { position: number; photos: Photo | null }[]
        | undefined,
    ),
    ruleRes?.data ?? [],
    calRes?.data ?? [],
  ];
  for (const pool of pools) {
    if (addPhotos(pool)) return Array.from(relatedMap.values());
  }
  if (relatedMap.size < 3) {
    const { data: fallbackPhotos } = await supabase
      .from("photos")
      .select(PHOTO_CARD_COLUMNS)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(4);
    addPhotos((fallbackPhotos ?? []) as Photo[]);
  }
  return Array.from(relatedMap.values()).slice(0, 3);
}
export function getPhotosForCalendarMonth(monthIndex: number, limit?: number) {
  return getPhotosForEntity(
    CALENDAR_JUNCTION,
    monthIndex,
    false,
    "calendar",
    `calendar-${monthIndex}`,
    limit,
  );
}
async function getEntityDetails(
  table: "collections" | "rule_collections",
  id: string,
) {
  "use cache";
  const tag = table === "collections" ? "collections" : "rules";
  const singular = table === "collections" ? "collection" : "rule";
  cacheTag(tag, `${singular}-${id}`);
  cacheLife("weeks");
  const { data, error } = await supabase
    .from(table)
    .select("title, description")
    .eq("id", id)
    .single();
  throwIfUnexpectedDbError(error, `getEntityDetails(${table}, ${id})`);
  return { data: data ?? null, error: error?.message ?? null };
}
export function getCollectionById(id: string) {
  return getEntityDetails("collections", id);
}
export function getRuleCollectionById(id: string) {
  return getEntityDetails("rule_collections", id);
}
export async function getCalendarMonthById(monthIndex: number) {
  "use cache";
  cacheTag("calendar", `calendar-${monthIndex}`);
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("calendar_collections")
    .select("title, description")
    .eq("id", monthIndex)
    .single();
  throwIfUnexpectedDbError(error, `getCalendarMonthById(${monthIndex})`);
  return { data: data ?? null, error: error?.message ?? null };
}
async function getEntityCollectionList(
  table: "collections" | "rule_collections",
  junctionTable: "photo_collections" | "photo_rule_collections",
) {
  "use cache";
  const tag = table === "collections" ? "collections" : "rules";
  cacheTag(tag, "photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from(table)
    .select(
      `id, title, description, cover_photo_id, created_at, photos!${junctionTable}(id, cloudinary_url, created_at)`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  throwIfUnexpectedDbError(error, `getEntityCollectionList(${table})`);
  return { data: data ?? [], error: error?.message ?? null };
}
export function getCuratedCollections() {
  return getEntityCollectionList("collections", "photo_collections");
}
export function getRuleCollectionsList() {
  return getEntityCollectionList("rule_collections", "photo_rule_collections");
}
export async function getCalendarCollectionsList() {
  "use cache";
  cacheTag("calendar", "photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("calendar_collections")
    .select(
      "id, title, description, cover_photo_id, photos!photo_calendar_collections(id, cloudinary_url, created_at)",
    )
    .order("id", { ascending: true })
    .order("taken_at", {
      referencedTable: "photos",
      ascending: false,
      nullsFirst: false,
    })
    .order("created_at", { referencedTable: "photos", ascending: false });
  throwIfUnexpectedDbError(error, "getCalendarCollectionsList");
  return { data: data ?? [], error: error?.message ?? null };
}
export async function getSeriesList(limit?: number) {
  "use cache";
  cacheTag("series", "photos");
  cacheLife("weeks");
  let query = supabase
    .from("series")
    .select(
      "id, title, description, cover_photo_id, created_at, series_photos(position, photos(id, title, cloudinary_url, width, height, created_at))",
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .order("position", { referencedTable: "series_photos", ascending: true });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  throwIfUnexpectedDbError(error, "getSeriesList");
  return { data: data ?? [], error: error?.message ?? null };
}
export async function getSeriesById(id: string) {
  "use cache";
  cacheTag(`series-${id}`, "series", "photos");
  cacheLife("weeks");
  const { data, error } = await supabase
    .from("series")
    .select(
      "id, title, description, cover_photo_id, created_at, series_photos(position, photos(id, title, description, cloudinary_url, cloudinary_public_id, width, height, camera_make, camera_model, focal_length, aperture, shutter_speed, iso, artist, taken_at, created_at))",
    )
    .eq("id", id)
    .order("position", { referencedTable: "series_photos", ascending: true })
    .single();
  throwIfUnexpectedDbError(error, `getSeriesById(${id})`);
  return { data: data ?? null, error: error?.message ?? null };
}
