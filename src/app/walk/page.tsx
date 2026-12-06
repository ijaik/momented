import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { STATIC_FALLBACK_PHOTOS } from "@/lib/constants/fallbackPhotos";
import { getWalkPhotos } from "@/lib/db/queries";
import { buildPageMetadata } from "@/lib/seo/metadata";
import type { Photo } from "@/types";
import GalleryWalk from "./GalleryWalk";
export const metadata: Metadata = buildPageMetadata({
  title: "Walk — 3D Gallery Passage Experience",
  description:
    "A first-person 3D curved gallery passage. Walk through light, shadows, and fine-art photography in an immersive WebGL gallery.",
  path: "/walk",
});
export default async function WalkPage() {
  let photos: Photo[] = [];
  try {
    photos = await getWalkPhotos();
  } catch (err) {
    console.warn("Failed to fetch gallery walk photos from database:", err);
  }
  if (photos.length === 0) photos = STATIC_FALLBACK_PHOTOS;
  return (
    <>
      <h1 className="sr-only">Gallery Walk — Momented</h1>
      <Link
        href="/"
        className="fixed top-5 left-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface/90 backdrop-blur-md border border-line text-xs font-mono uppercase tracking-widest text-muted hover:text-ink transition-colors shadow-xs"
        title="Exit to Momented Home"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Exit</span>
      </Link>
      <GalleryWalk photos={photos} />
      <nav aria-label="Photographs in this corridor" className="sr-only">
        <ul>
          {photos.map((p, index) => (
            <li key={p.id}>
              <Link href={`/photo/${p.id}`}>
                {p.title || `Frame ${index + 1}`}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
