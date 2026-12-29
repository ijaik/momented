"use server";
import { siteConfig } from "@/config/site";
import { verifyAdminSession } from "@/lib/auth/auth";
import { revalidatePhotos } from "@/lib/cache/tags";
import {
  deletePhotoFromDb,
  deleteUnreferencedCloudinaryAsset,
  updatePhotoInDb,
} from "@/lib/db/mutations";
import {
  assertValidUUID,
  isCloudinaryPublicIdInFolder,
  parsePhotoEditInput,
} from "@/lib/utils/validation";
export async function deleteCloudinaryAssetAction(
  publicId: string,
): Promise<{ success: boolean }> {
  await verifyAdminSession();
  const folder =
    process.env.NODE_ENV === "development"
      ? siteConfig.cloudinary.folderDev
      : siteConfig.cloudinary.folderProd;
  if (!isCloudinaryPublicIdInFolder(publicId, folder))
    throw new Error("Invalid image identifier.");
  await deleteUnreferencedCloudinaryAsset(publicId);
  return { success: true };
}
export async function deletePhotoAction(
  id: string,
  publicId?: string,
): Promise<{ success: boolean }> {
  await verifyAdminSession();
  assertValidUUID(id, "Photo ID");
  await deletePhotoFromDb(id, publicId);
  revalidatePhotos(id);
  return { success: true };
}
export async function editPhotoAction(
  id: string,
  title: string,
  description: string,
  collectionIds: string[],
  ruleIds: string[],
): Promise<{ success: boolean }> {
  await verifyAdminSession();
  const parsed = parsePhotoEditInput({
    id,
    title,
    description,
    collectionIds,
    ruleIds,
  });
  await updatePhotoInDb(id, parsed);
  revalidatePhotos(id);
  return { success: true };
}
