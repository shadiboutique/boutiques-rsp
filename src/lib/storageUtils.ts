import { ref, uploadString, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from './firebase';
import { compressImageFile } from './imageUtils';

export type MediaFolder = 'products' | 'custom_orders' | 'branding' | 'receipts';

function sanitizeFileSegment(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'image';
}

/**
 * Compresses a user-selected File and uploads it directly to Firebase Storage
 * under shops/{shopId}/{folder}/{timestamp}_{name}.jpg, returning the HTTPS download URL.
 * If Storage is unavailable/unconfigured yet, throws a clear descriptive error so callers can handle gracefully.
 */
export async function uploadImageFileToCloudStorage(
  shopId: string,
  folder: MediaFolder,
  file: File,
  maxDimension = 1000,
  quality = 0.8
): Promise<string> {
  const compressedDataUrl = await compressImageFile(file, maxDimension, quality);
  return uploadDataUrlToCloudStorage(shopId, folder, compressedDataUrl, file.name);
}

/**
 * Uploads a base64 data URL (e.g. from localStorage migration or canvas compression)
 * to Firebase Storage and returns the public download URL with embedded Firebase access token.
 */
export async function uploadDataUrlToCloudStorage(
  shopId: string,
  folder: MediaFolder,
  dataUrl: string,
  nameHint = 'photo.jpg'
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }

  const safeName = sanitizeFileSegment(nameHint.replace(/\.[a-zA-Z0-9]+$/, ''));
  const fileKey = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}_${safeName}.jpg`;
  const storagePath = `shops/${shopId}/${folder}/${fileKey}`;
  const storageRef = ref(storage, storagePath);

  try {
    await uploadString(storageRef, dataUrl, 'data_url', {
      contentType: 'image/jpeg',
      cacheControl: 'public,max-age=31536000',
    });
    return await getDownloadURL(storageRef);
  } catch (err) {
    // Fallback attempt via raw Blob upload if uploadString encountered an encoding quirk
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await uploadBytes(storageRef, blob, {
        contentType: blob.type || 'image/jpeg',
        cacheControl: 'public,max-age=31536000',
      });
      return await getDownloadURL(storageRef);
    } catch {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Firebase Storage upload failed (${message})`);
    }
  }
}

/**
 * Safely deletes an object stored inside our Firebase Storage bucket when removed/replaced.
 */
export async function safeDeleteCloudImage(url: string): Promise<void> {
  if (!url || !url.includes('firebasestorage.googleapis.com')) return;
  try {
    const fileRef = ref(storage, url);
    await deleteObject(fileRef);
  } catch {
    // Ignore missing object or already deleted URLs so UI flow stays smooth
  }
}

/**
 * Strips any oversized raw data URLs before persisting to Firestore documents (max ~900KB doc limit),
 * ensuring Firestore never crashes with resource-exhausted if Storage upload failed offline.
 */
export function isDataImageUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('data:image/'));
}
