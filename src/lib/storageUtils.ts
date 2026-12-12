import { compressImageFile } from './imageUtils';

/**
 * Media storage helper.
 *
 * Pictures (and videos) are stored on Cloudinary using an UNSIGNED upload preset.
 * Everything else (login, inventory, bookings, bills, settings...) stays on Firebase.
 *
 * The exported function names/signatures are unchanged from the old Firebase Storage
 * version, so InventoryView, CustomDressOrdersView, SettingsView and migrationService
 * keep working without edits. Returned values are Cloudinary secure_url strings, which are
 * saved in the same Firestore fields as before.
 *
 * NEVER put the Cloudinary API Secret in this file.
 */

const CLOUDINARY_CLOUD_NAME = 'svy6xekc';
const CLOUDINARY_UPLOAD_PRESET = 'shadi_boutiques_images';
const IMAGE_ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
const VIDEO_ENDPOINT = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB (after compression images are far smaller)
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // Cloudinary free plan video limit is 100 MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type MediaFolder = 'products' | 'custom_orders' | 'branding' | 'receipts';

interface CloudinaryResponse {
  secure_url?: string;
  public_id?: string;
  error?: { message?: string };
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, body] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/jpeg';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function postToCloudinary(
  endpoint: string,
  file: Blob,
  fileName: string,
  tag: string,
  onProgress?: (pct: number) => void
): Promise<{ url: string; publicId: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file, fileName);
    form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    form.append('tags', tag);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let res: CloudinaryResponse = {};
      try {
        res = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error('Unexpected response from Cloudinary.'));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && res.secure_url) {
        resolve({ url: res.secure_url, publicId: res.public_id || '' });
      } else {
        reject(new Error(res.error?.message || `Cloudinary upload failed (${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading. Check your connection.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out.'));
    xhr.timeout = 120_000;
    xhr.send(form);
  });
}

/**
 * Compresses a user-selected image File and uploads it to Cloudinary,
 * returning the HTTPS secure_url. Throws a clear error on failure so callers can fall back.
 * `shopId` is kept only for API compatibility with the old function.
 */
export async function uploadImageFileToCloudStorage(
  shopId: string,
  folder: MediaFolder,
  file: File,
  maxDimension = 1000,
  quality = 0.8
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Only image files are allowed.');
  }
  const compressedDataUrl = await compressImageFile(file, maxDimension, quality);
  return uploadDataUrlToCloudStorage(shopId, folder, compressedDataUrl, file.name);
}

/**
 * Uploads a base64 data URL (canvas-compressed photo or localStorage migration) to Cloudinary
 * and returns the secure_url. Non-image / already-remote URLs are returned untouched.
 */
export async function uploadDataUrlToCloudStorage(
  _shopId: string,
  folder: MediaFolder,
  dataUrl: string,
  nameHint = 'photo.jpg'
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  const blob = dataUrlToBlob(dataUrl);
  if (!ALLOWED_IMAGE_TYPES.includes(blob.type)) {
    throw new Error('Only JPG, PNG or WebP images are allowed.');
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is too large (max 10 MB).');
  }
  const { url } = await postToCloudinary(IMAGE_ENDPOINT, blob, nameHint, folder);
  return url;
}

/**
 * Uploads a video File to Cloudinary and returns the secure_url + public_id.
 * (Ready for use; no screen in the app uploads videos yet.)
 */
export async function uploadVideoFileToCloudStorage(
  file: File,
  folder: MediaFolder = 'products',
  onProgress?: (pct: number) => void
): Promise<{ url: string; publicId: string }> {
  if (!file.type.startsWith('video/')) throw new Error('Only video files are allowed.');
  if (file.size > MAX_VIDEO_BYTES) throw new Error('Video is too large (max 100 MB).');
  return postToCloudinary(VIDEO_ENDPOINT, file, file.name, folder, onProgress);
}

/**
 * Extracts the Cloudinary public_id from a secure_url (useful for a future server-side delete).
 */
export function getCloudinaryPublicId(url?: string): string | null {
  if (!url || !url.includes('res.cloudinary.com')) return null;
  const m = /\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/.exec(url.split('?')[0]);
  return m ? m[1] : null;
}

/**
 * Deleting a Cloudinary asset needs the API Secret, so it must NEVER be done from the browser.
 * Replaced/removed images are simply unlinked from the record (they stay in Cloudinary until
 * removed from the Media Library or via a secure Worker endpoint later). Legacy Firebase Storage
 * URLs are left untouched.
 */
export async function safeDeleteCloudImage(_url: string): Promise<void> {
  return;
}

/**
 * True for raw base64 image data URLs (kept so oversized inline images can be filtered
 * before saving to Firestore).
 */
export function isDataImageUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('data:image/'));
}
