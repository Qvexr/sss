import type { Album, AlbumPhotoCounts, PhotoCategory, PhotoItem } from './archiveTypes';

export const ARCHIVE_STORAGE_KEY = 'sugumwah_archive_v2';
export const MAX_ALBUM_NAME_LENGTH = 60;
export const MAX_ORIGINAL_FILE_BYTES = 40 * 1024 * 1024; // 40 MB matches storage.rules
export const DEFAULT_COVER_FALLBACK = '/cover_monsoon_goa_1797699900321.jpg';

export const DAY_ONE_ALBUM_ID = 'day-one';
export const ZEROTH_ALBUM_ID = 'zeroth';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateAlbumName(name: string): ValidationResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter an album name.' };
  }
  if (trimmed.length > MAX_ALBUM_NAME_LENGTH) {
    return {
      valid: false,
      error: `Album name must be ${MAX_ALBUM_NAME_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function validateOriginalFileSize(sizeBytes: number): ValidationResult {
  if (sizeBytes <= 0) {
    return { valid: false, error: 'Selected file appears to be empty.' };
  }
  if (sizeBytes > MAX_ORIGINAL_FILE_BYTES) {
    return {
      valid: false,
      error: 'Original file exceeds the 40 MB limit.',
    };
  }
  return { valid: true };
}

export function isValidImageFile(file: { type: string; name: string }): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name);
}

/**
 * Normalizes a pasted image URL so GitHub blob links, Google Drive links,
 * Dropbox share links, and flat root filenames (e.g. "IMG_1352.jpg") all
 * render cleanly as pure images.
 */
export function normalizeImageUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return null;

  // Reject dangerous schemes
  if (/^(javascript|vbscript|data:text\/|data:application\/)/i.test(trimmed)) {
    return null;
  }

  // Allow safe data:image URLs (from local phone previews)
  if (/^data:image\//i.test(trimmed)) {
    return trimmed;
  }

  // Convert GitHub file page URLs to raw image URLs
  // e.g. https://github.com/user/repo/blob/main/IMG_1352.jpg -> https://raw.githubusercontent.com/user/repo/main/IMG_1352.jpg
  const ghBlobMatch = trimmed.match(
    /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/blob\/([^/\s]+)\/(.+)$/i
  );
  if (ghBlobMatch) {
    const [, owner, repo, branch, path] = ghBlobMatch;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  }

  // Convert Google Drive share links into embeddable direct image links
  const driveFileMatch = trimmed.match(
    /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i
  );
  if (driveFileMatch) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(
    /^https?:\/\/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/i
  );
  if (driveOpenMatch) {
    return `https://lh3.googleusercontent.com/d/${driveOpenMatch[1]}`;
  }

  // Convert Dropbox share links to raw inline images
  if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  // Standard https:// or http:// URL
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }

  // Root-relative local path (e.g. "/IMG_1352.jpg")
  if (/^\/[^/\s][^\s]*$/.test(trimmed)) {
    return trimmed;
  }

  // Bare flat filename uploaded to root (e.g. "IMG_1352.jpg" or "1352.png")
  if (/^[a-zA-Z0-9._\-%()]+\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(trimmed)) {
    return `/${trimmed}`;
  }

  return null;
}

/**
 * Extracts a clean, short photo title from a URL or filename without showing the raw URL.
 */
export function titleFromImageUrl(url: string, fallbackIndex?: number): string {
  const withoutQuery = url.split('?')[0].split('#')[0];
  const segment = withoutQuery.split('/').pop() || '';
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    decoded = segment;
  }
  const stripped = decoded
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  if (stripped && stripped.length <= 80 && !/^https?$/i.test(stripped)) {
    return stripped;
  }
  return fallbackIndex !== undefined ? `photo ${fallbackIndex + 1}` : 'photo';
}

/**
 * Parses a block of pasted URLs (one per line, or separated by whitespace/commas)
 * into clean normalized image URLs while skipping invalid entries.
 */
export function parseBulkImageUrls(input: string): { validUrls: string[]; invalidCount: number } {
  const rawTokens = input
    .split(/[\n\r,]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const validUrls: string[] = [];
  let invalidCount = 0;

  for (const token of rawTokens) {
    const normalized = normalizeImageUrl(token);
    if (normalized) {
      validUrls.push(normalized);
    } else {
      invalidCount += 1;
    }
  }

  return { validUrls, invalidCount };
}

/**
 * Extracts a photo sequence number like 1352 or 1404 from a filename or URL.
 */
export function extractPhotoNumber(nameOrUrl: string): number | null {
  const clean = nameOrUrl.split('?')[0].split('#')[0].split('/').pop() || nameOrUrl;
  const matches = clean.match(/\d{3,5}/g);
  if (!matches) return null;
  for (const m of matches) {
    const num = Number(m);
    if (num >= 1000 && num <= 9999) return num;
  }
  return null;
}

/**
 * Automatically maps numbered photos to the user's two albums:
 * 1352-1377 -> "day one"
 * 1401-1504 -> "zeroth"
 */
export function detectAlbumIdFromPhotoName(nameOrUrl: string): string | null {
  const num = extractPhotoNumber(nameOrUrl);
  if (num === null) return null;
  if (num >= 1352 && num <= 1377) return DAY_ONE_ALBUM_ID;
  if (num >= 1401 && num <= 1504) return ZEROTH_ALBUM_ID;
  return null;
}

/**
 * Builds a clean PhotoItem record from a normalized image URL.
 */
export function createPhotoFromUrl(
  albumId: string,
  category: PhotoCategory,
  url: string,
  options?: {
    title?: string;
    published?: boolean;
    createdBy?: string;
    nowIso?: string;
    index?: number;
  }
): PhotoItem {
  const title = (options?.title?.trim() || titleFromImageUrl(url, options?.index)).slice(0, 120);
  return {
    id: generateId(category.toLowerCase()),
    albumId,
    category,
    title,
    thumbnailUrl: url,
    originalUrl: url,
    published: options?.published ?? true,
    createdBy: options?.createdBy,
    createdAt: options?.nowIso ?? new Date().toISOString(),
  };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 40) || 'item';
  return `${safePrefix}_${Date.now()}_${rand}`;
}

export function slugifyName(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'album'
  );
}

export function buildPhotoStoragePaths(
  albumId: string,
  category: PhotoCategory,
  photoId: string,
  safeFileName: string
): { originalPath: string; thumbnailPath: string } {
  return {
    originalPath: `albums/${albumId}/${category}/originals/${photoId}_${safeFileName}`,
    thumbnailPath: `albums/${albumId}/${category}/thumbs/${photoId}.jpg`,
  };
}

export function formatFileSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getAlbumPhotoCounts(album: Album): AlbumPhotoCounts {
  if (album.photos.length > 0) {
    let digicam = 0;
    let phone = 0;
    for (const photo of album.photos) {
      if (photo.category === 'DIGICAM') digicam += 1;
      if (photo.category === 'PHONE') phone += 1;
    }
    return { digicam, phone, total: digicam + phone };
  }
  const digicam = album.digicamCount ?? 0;
  const phone = album.phoneCount ?? 0;
  return { digicam, phone, total: digicam + phone };
}

export function getPhotosByCategory(album: Album, category: PhotoCategory): PhotoItem[] {
  return album.photos.filter((photo) => photo.category === category);
}

export function createAlbumRecord(
  albums: Album[],
  name: string,
  coverUrl?: string,
  nowIso: string = new Date().toISOString(),
  published: boolean = true
): Album[] {
  const trimmed = name.trim();
  const album: Album = {
    id: generateId(slugifyName(trimmed)),
    name: trimmed,
    coverUrl: coverUrl?.trim() || DEFAULT_COVER_FALLBACK,
    published,
    digicamCount: 0,
    phoneCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    photos: [],
  };
  return [album, ...albums];
}

export function renameAlbumRecord(
  albums: Album[],
  albumId: string,
  newName: string,
  nowIso: string = new Date().toISOString()
): Album[] {
  const trimmed = newName.trim();
  return albums.map((album) =>
    album.id === albumId ? { ...album, name: trimmed, updatedAt: nowIso } : album
  );
}

export function setAlbumPublishedRecord(
  albums: Album[],
  albumId: string,
  published: boolean,
  nowIso: string = new Date().toISOString()
): Album[] {
  return albums.map((album) =>
    album.id === albumId
      ? {
          ...album,
          published,
          updatedAt: nowIso,
          photos: album.photos.map((photo) => ({ ...photo, published })),
        }
      : album
  );
}

export function updateAlbumCoverRecord(
  albums: Album[],
  albumId: string,
  coverUrl: string,
  nowIso: string = new Date().toISOString()
): Album[] {
  return albums.map((album) =>
    album.id === albumId ? { ...album, coverUrl, updatedAt: nowIso } : album
  );
}

export function deleteAlbumRecord(albums: Album[], albumId: string): Album[] {
  return albums.filter((album) => album.id !== albumId);
}

export function addPhotosToAlbumRecord(
  albums: Album[],
  albumId: string,
  newPhotos: PhotoItem[],
  nowIso: string = new Date().toISOString()
): Album[] {
  if (newPhotos.length === 0) return albums;
  return albums.map((album) => {
    if (album.id !== albumId) return album;
    const photos = [...newPhotos, ...album.photos];
    return {
      ...album,
      photos,
      digicamCount: photos.filter((p) => p.category === 'DIGICAM').length,
      phoneCount: photos.filter((p) => p.category === 'PHONE').length,
      updatedAt: nowIso,
    };
  });
}

export function deletePhotoFromAlbumRecord(
  albums: Album[],
  albumId: string,
  photoId: string,
  nowIso: string = new Date().toISOString()
): Album[] {
  return albums.map((album) => {
    if (album.id !== albumId) return album;
    const photos = album.photos.filter((photo) => photo.id !== photoId);
    return {
      ...album,
      photos,
      digicamCount: photos.filter((p) => p.category === 'DIGICAM').length,
      phoneCount: photos.filter((p) => p.category === 'PHONE').length,
      updatedAt: nowIso,
    };
  });
}

export function getNextPhotoIndex(currentIndex: number, total: number): number {
  if (total <= 0) return -1;
  return (currentIndex + 1) % total;
}

export function getPrevPhotoIndex(currentIndex: number, total: number): number {
  if (total <= 0) return -1;
  return (currentIndex - 1 + total) % total;
}

export function formatPhotoCounter(index: number, total: number): string {
  if (total <= 0 || index < 0) return '00 / 00';
  const current = String(index + 1).padStart(2, '0');
  const max = String(total).padStart(2, '0');
  return `${current} / ${max}`;
}

export function loadLocalArchive(): Album[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ARCHIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return (parsed as Album[]).map((album) => ({
      ...album,
      published: typeof album.published === 'boolean' ? album.published : true,
    }));
  } catch {
    return null;
  }
}

export function loadArchiveFromStorage(seedAlbums: Album[]): Album[] {
  return loadLocalArchive() ?? seedAlbums;
}

export function saveArchiveToStorage(albums: Album[]): { ok: boolean; error?: string } {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(albums));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        'Browser storage is full for local preview. Use photo URLs or sign in with Firebase to save more full-resolution photos.',
    };
  }
}
