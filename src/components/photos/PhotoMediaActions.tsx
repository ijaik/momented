"use client";
import DownloadButton from "@/components/photos/DownloadButton";
import ShareButton from "@/components/photos/ShareButton";
import WallpaperPreviewButton from "@/components/photos/WallpaperPreviewButton";
import type { Photo } from "@/types";

interface PhotoMediaActionsProps {
  photo: Photo;
  fileName: string;
  shareTitle: string;
  variant?: "compact" | "stacked";
  className?: string;
  downloadCount?: number;
  shareCount?: number;
}
export default function PhotoMediaActions({
  photo,
  fileName,
  shareTitle,
  variant = "compact",
  className,
  downloadCount,
  shareCount,
}: PhotoMediaActionsProps) {
  if (variant === "stacked") {
    return (
      <>
        <DownloadButton
          photoId={photo.id}
          cloudinaryUrl={photo.cloudinary_url}
          downloadCount={downloadCount ?? 0}
          fileName={fileName}
          variant="primary"
        />
        <div className="grid grid-cols-2 gap-3">
          <ShareButton
            title={shareTitle}
            photoId={photo.id}
            imageUrl={photo.cloudinary_url}
            shareCount={shareCount ?? 0}
          />
          <WallpaperPreviewButton photo={photo} fileName={fileName} />
        </div>
      </>
    );
  }
  return (
    <>
      <WallpaperPreviewButton
        photo={photo}
        fileName={fileName}
        className={className}
        variant="compact"
      />
      <DownloadButton
        photoId={photo.id}
        cloudinaryUrl={photo.cloudinary_url}
        downloadCount={downloadCount}
        fileName={fileName}
        className={className}
        variant="compact"
      />
      <ShareButton
        title={shareTitle}
        photoId={photo.id}
        imageUrl={photo.cloudinary_url}
        shareCount={shareCount}
        className={className}
        variant="compact"
      />
    </>
  );
}
