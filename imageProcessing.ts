/**
 * Client-side photo upload preparation.
 *
 * CRITICAL (Original Quality Guarantee):
 * The uploaded `originalFile` is NEVER re-encoded, resized, or compressed.
 * It is uploaded byte-for-byte intact to Firebase Storage under
 * `albums/{albumId}/{category}/originals/...`.
 *
 * Only a separate lightweight thumbnail Blob (max 720px, JPEG 0.78) is generated
 * for fast responsive grid rendering in `thumbs/...`.
 */

export interface PreparedPhotoUpload {
  /** Exact, untouched original file — zero permanent compression */
  originalFile: File;
  /** Lightweight preview thumbnail Blob for fast grid loading */
  thumbnailBlob: Blob;
  /** True if browser could decode dimensions; false for rare formats like raw HEIC on desktop */
  dimensionsDetected: boolean;
  width?: number;
  height?: number;
  originalSizeBytes: number;
  originalMimeType: string;
  title: string;
}

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled photo';
}

export function sanitizeStorageFileName(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[^a-zA-Z0-9._\-]/g, '_')
    .replace(/_+/g, '_');
  return cleaned.slice(0, 120) || 'photo.jpg';
}

function loadImageFromObjectUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Browser could not decode image for thumbnail.'));
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode thumbnail blob.'));
      },
      mimeType,
      quality
    );
  });
}

export async function preparePhotoUpload(file: File): Promise<PreparedPhotoUpload> {
  const title = stripFileExtension(file.name);
  const originalMimeType = file.type || 'image/jpeg';
  const originalSizeBytes = file.size;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromObjectUrl(objectUrl);
    const width = img.naturalWidth;
    const height = img.naturalHeight;

    const maxThumbDimension = 720;
    const ratio = Math.min(1, maxThumbDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * ratio));
    const targetHeight = Math.max(1, Math.round(height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      return {
        originalFile: file,
        thumbnailBlob: file,
        dimensionsDetected: true,
        width,
        height,
        originalSizeBytes,
        originalMimeType,
        title,
      };
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const thumbnailBlob = await canvasToBlob(canvas, 'image/jpeg', 0.78);

    return {
      originalFile: file,
      thumbnailBlob,
      dimensionsDetected: true,
      width,
      height,
      originalSizeBytes,
      originalMimeType,
      title,
    };
  } catch {
    // Graceful fallback (e.g., HEIC on browsers without canvas decode):
    // preserve exact original file without modifying or failing.
    return {
      originalFile: file,
      thumbnailBlob: file,
      dimensionsDetected: false,
      originalSizeBytes,
      originalMimeType,
      title,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function fetchAssetAsBlob(url: string): Promise<{ blob: Blob; mimeType: string }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Unable to fetch image asset (${response.status}).`);
  }
  const blob = await response.blob();
  return {
    blob,
    mimeType: blob.type || 'image/jpeg',
  };
}
