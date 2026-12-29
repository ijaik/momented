import { getOptimizedImageUrl } from "@/lib/cloudinary/cloudinaryUtils";

const SHARE_IMAGE_TIMEOUT_MS = 10_000;
export async function imageUrlToFile(imageUrl: string): Promise<File | null> {
  const jpegUrl = getOptimizedImageUrl(imageUrl, 1600, { format: "jpg" });
  try {
    const response = await fetch(jpegUrl, {
      signal: AbortSignal.timeout(SHARE_IMAGE_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`Fetch failed with status ${response.status}`);
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) throw new Error("Not an image");
    return new File([blob], "momented-photograph.jpg", {
      type: blob.type || "image/jpeg",
    });
  } catch (error) {
    console.warn("Primary fetch failed, attempting canvas fallback:", error);
    const blob = await new Promise<Blob | null>((resolve) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((b) => resolve(b || null), "image/jpeg", 0.92);
        } else {
          resolve(null);
        }
      };
      img.onerror = (e) => {
        console.error("Canvas image load failed", e);
        resolve(null);
      };
      img.src = jpegUrl;
    });
    if (!blob) return null;
    return new File([blob], "momented-photograph.jpg", { type: "image/jpeg" });
  }
}
export async function copyText(text: string): Promise<void> {
  if (!navigator.clipboard?.writeText)
    throw new Error("Clipboard API not available");
  await navigator.clipboard.writeText(text);
}
