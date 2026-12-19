import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from 'firebase/storage';
import {
  ADMIN_EMAILS,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import type { Album, PhotoCategory, PhotoItem } from './archiveTypes';
import { buildPhotoStoragePaths, generateId, slugifyName } from './archive';
import {
  fetchAssetAsBlob,
  preparePhotoUpload,
  sanitizeStorageFileName,
} from './imageProcessing';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

export async function checkIsAdmin(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email && ADMIN_EMAILS.includes(email.toLowerCase())) {
    return true;
  }
  try {
    const adminDoc = await getDoc(doc(db, 'admins', uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

export async function fetchCloudAlbums(includeUnpublished: boolean): Promise<Album[]> {
  const path = 'albums';
  try {
    const q = includeUnpublished
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('published', '==', true), limit(50));

    const snapshot = await getDocs(q);
    const albums: Album[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        name: String(data.name ?? 'Untitled Album'),
        coverUrl: String(data.coverUrl ?? ''),
        coverStoragePath:
          typeof data.coverStoragePath === 'string' ? data.coverStoragePath : undefined,
        published: Boolean(data.published),
        digicamCount: typeof data.digicamCount === 'number' ? data.digicamCount : 0,
        phoneCount: typeof data.phoneCount === 'number' ? data.phoneCount : 0,
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
        photos: [],
      };
    });

    // Load photos for each album in parallel (bounded by limit(200))
    const hydrated = await Promise.all(
      albums.map(async (album) => {
        const photos = await fetchCloudPhotos(album.id, includeUnpublished);
        return { ...album, photos };
      })
    );

    return hydrated.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudPhotos(
  albumId: string,
  includeUnpublished: boolean
): Promise<PhotoItem[]> {
  const path = `albums/${albumId}/photos`;
  try {
    const q = includeUnpublished
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('published', '==', true), limit(200));

    const snapshot = await getDocs(q);
    const photos: PhotoItem[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        albumId: String(data.albumId ?? albumId),
        category: data.category === 'PHONE' ? 'PHONE' : 'DIGICAM',
        title: String(data.title ?? 'Untitled photo'),
        thumbnailUrl: String(data.thumbnailUrl ?? data.originalUrl ?? ''),
        thumbnailStoragePath:
          typeof data.thumbnailStoragePath === 'string' ? data.thumbnailStoragePath : undefined,
        originalUrl: String(data.originalUrl ?? ''),
        originalStoragePath:
          typeof data.originalStoragePath === 'string' ? data.originalStoragePath : undefined,
        width: typeof data.width === 'number' ? data.width : undefined,
        height: typeof data.height === 'number' ? data.height : undefined,
        originalSizeBytes:
          typeof data.originalSizeBytes === 'number' ? data.originalSizeBytes : undefined,
        originalMimeType:
          typeof data.originalMimeType === 'string' ? data.originalMimeType : undefined,
        published: Boolean(data.published),
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
        createdAt: toIsoString(data.createdAt),
      };
    });

    return photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudAlbum(params: {
  name: string;
  coverUrl: string;
  coverStoragePath?: string;
  published: boolean;
  uid: string;
  explicitId?: string;
}): Promise<Album> {
  const albumId = params.explicitId || generateId(slugifyName(params.name));
  const path = `albums/${albumId}`;
  const trimmedName = params.name.trim();

  const payload: Record<string, unknown> = {
    name: trimmedName,
    coverUrl: params.coverUrl,
    published: params.published,
    digicamCount: 0,
    phoneCount: 0,
    createdBy: params.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.coverStoragePath) {
    payload.coverStoragePath = params.coverStoragePath;
  }

  try {
    await setDoc(doc(db, 'albums', albumId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: albumId,
      name: trimmedName,
      coverUrl: params.coverUrl,
      coverStoragePath: params.coverStoragePath,
      published: params.published,
      digicamCount: 0,
      phoneCount: 0,
      createdBy: params.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
      photos: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameCloudAlbum(albumId: string, newName: string): Promise<void> {
  const path = `albums/${albumId}`;
  try {
    await updateDoc(doc(db, 'albums', albumId), {
      name: newName.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setCloudAlbumPublished(
  albumId: string,
  published: boolean
): Promise<void> {
  const path = `albums/${albumId}`;
  try {
    const photosSnap = await getDocs(query(collection(db, `albums/${albumId}/photos`), limit(400)));
    const batch = writeBatch(db);
    batch.update(doc(db, 'albums', albumId), {
      published,
      updatedAt: serverTimestamp(),
    });
    for (const photoDoc of photosSnap.docs) {
      batch.update(photoDoc.ref, { published });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadCloudAlbumCover(
  albumId: string,
  file: File,
  previousStoragePath?: string
): Promise<{ coverUrl: string; coverStoragePath: string }> {
  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `albums/${albumId}/cover/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, file, {
    contentType: file.type || 'image/jpeg',
    cacheControl: 'public,max-age=31536000',
  });
  const coverUrl = await getDownloadURL(storageRef);

  const path = `albums/${albumId}`;
  try {
    await updateDoc(doc(db, 'albums', albumId), {
      coverUrl,
      coverStoragePath: storagePath,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  if (previousStoragePath && previousStoragePath !== storagePath) {
    deleteObject(ref(storage, previousStoragePath)).catch(() => {
      // Ignore missing legacy cover file cleanup error
    });
  }

  return { coverUrl, coverStoragePath: storagePath };
}

export async function setCloudAlbumCoverFromUrl(
  albumId: string,
  coverUrl: string
): Promise<void> {
  const path = `albums/${albumId}`;
  try {
    await updateDoc(doc(db, 'albums', albumId), {
      coverUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Uploads raw, UNCOMPRESSED original files directly to Firebase Storage,
 * alongside a separate lightweight thumbnail Blob for fast grid rendering.
 */
export async function uploadCloudPhotos(params: {
  albumId: string;
  category: PhotoCategory;
  files: File[];
  published: boolean;
  uid: string;
  onProgress?: (current: number, total: number, filename: string) => void;
}): Promise<PhotoItem[]> {
  const uploaded: PhotoItem[] = [];
  const total = params.files.length;

  for (let i = 0; i < total; i += 1) {
    const file = params.files[i];
    params.onProgress?.(i + 1, total, file.name);

    const prepared = await preparePhotoUpload(file);
    const photoId = generateId(params.category.toLowerCase());
    const safeName = sanitizeStorageFileName(file.name);
    const { originalPath, thumbnailPath } = buildPhotoStoragePaths(
      params.albumId,
      params.category,
      photoId,
      safeName
    );

    // 1. Upload untouched original file (ZERO permanent compression)
    const originalRef = ref(storage, originalPath);
    await uploadBytes(originalRef, prepared.originalFile, {
      contentType: prepared.originalMimeType,
      cacheControl: 'public,max-age=31536000',
    });
    const originalUrl = await getDownloadURL(originalRef);

    // 2. Upload lightweight thumbnail preview
    const thumbRef = ref(storage, thumbnailPath);
    await uploadBytes(thumbRef, prepared.thumbnailBlob, {
      contentType: prepared.thumbnailBlob.type || 'image/jpeg',
      cacheControl: 'public,max-age=31536000',
    });
    const thumbnailUrl = await getDownloadURL(thumbRef);

    // 3. Write photo metadata + increment album counter atomically
    const photoDocPath = `albums/${params.albumId}/photos/${photoId}`;
    const docData: Record<string, unknown> = {
      albumId: params.albumId,
      category: params.category,
      title: prepared.title.slice(0, 120),
      thumbnailUrl,
      thumbnailStoragePath: thumbnailPath,
      originalUrl,
      originalStoragePath: originalPath,
      originalSizeBytes: prepared.originalSizeBytes,
      originalMimeType: prepared.originalMimeType.slice(0, 100),
      published: params.published,
      createdBy: params.uid,
      createdAt: serverTimestamp(),
    };
    if (prepared.dimensionsDetected && prepared.width && prepared.height) {
      docData.width = Math.round(prepared.width);
      docData.height = Math.round(prepared.height);
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'albums', params.albumId, 'photos', photoId), docData);
      batch.update(doc(db, 'albums', params.albumId), {
        [params.category === 'DIGICAM' ? 'digicamCount' : 'phoneCount']: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, photoDocPath);
    }

    uploaded.push({
      id: photoId,
      albumId: params.albumId,
      category: params.category,
      title: prepared.title.slice(0, 120),
      thumbnailUrl,
      thumbnailStoragePath: thumbnailPath,
      originalUrl,
      originalStoragePath: originalPath,
      width: prepared.width,
      height: prepared.height,
      originalSizeBytes: prepared.originalSizeBytes,
      originalMimeType: prepared.originalMimeType,
      published: params.published,
      createdBy: params.uid,
      createdAt: new Date().toISOString(),
    });
  }

  return uploaded;
}

/**
 * Adds photo items from direct image URLs straight into Firestore (no blob re-upload needed).
 * They render strictly as pure photographs inside the gallery and lightbox.
 */
export async function addCloudPhotoUrls(params: {
  albumId: string;
  category: PhotoCategory;
  items: { url: string; title: string }[];
  published: boolean;
  uid: string;
}): Promise<PhotoItem[]> {
  const added: PhotoItem[] = [];
  if (params.items.length === 0) return added;

  for (const item of params.items) {
    const photoId = generateId(params.category.toLowerCase());
    const cleanTitle = (item.title.trim() || 'photo').slice(0, 120);
    const photoDocPath = `albums/${params.albumId}/photos/${photoId}`;
    const docData: Record<string, unknown> = {
      albumId: params.albumId,
      category: params.category,
      title: cleanTitle,
      thumbnailUrl: item.url,
      originalUrl: item.url,
      published: params.published,
      createdBy: params.uid,
      createdAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'albums', params.albumId, 'photos', photoId), docData);
      batch.update(doc(db, 'albums', params.albumId), {
        [params.category === 'DIGICAM' ? 'digicamCount' : 'phoneCount']: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, photoDocPath);
    }

    added.push({
      id: photoId,
      albumId: params.albumId,
      category: params.category,
      title: cleanTitle,
      thumbnailUrl: item.url,
      originalUrl: item.url,
      published: params.published,
      createdBy: params.uid,
      createdAt: new Date().toISOString(),
    });
  }

  return added;
}

export async function deleteCloudPhoto(albumId: string, photo: PhotoItem): Promise<void> {
  const path = `albums/${albumId}/photos/${photo.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'albums', albumId, 'photos', photo.id));
    batch.update(doc(db, 'albums', albumId), {
      [photo.category === 'DIGICAM' ? 'digicamCount' : 'phoneCount']: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  if (photo.originalStoragePath) {
    deleteObject(ref(storage, photo.originalStoragePath)).catch(() => {});
  }
  if (photo.thumbnailStoragePath && photo.thumbnailStoragePath !== photo.originalStoragePath) {
    deleteObject(ref(storage, photo.thumbnailStoragePath)).catch(() => {});
  }
}

export async function deleteCloudAlbum(album: Album): Promise<void> {
  const path = `albums/${album.id}`;
  try {
    for (const photo of album.photos) {
      await deleteDoc(doc(db, 'albums', album.id, 'photos', photo.id));
      if (photo.originalStoragePath) {
        deleteObject(ref(storage, photo.originalStoragePath)).catch(() => {});
      }
      if (photo.thumbnailStoragePath) {
        deleteObject(ref(storage, photo.thumbnailStoragePath)).catch(() => {});
      }
    }
    await deleteDoc(doc(db, 'albums', album.id));
    if (album.coverStoragePath) {
      deleteObject(ref(storage, album.coverStoragePath)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit admin-triggered migration of existing localStorage / starter albums
 * and photographs into Firebase Storage and Cloud Firestore.
 */
export async function migrateLocalAlbumsToCloud(params: {
  albums: Album[];
  uid: string;
  onProgress?: (message: string) => void;
}): Promise<{ migratedAlbums: number; migratedPhotos: number; skippedAlbums: number }> {
  let migratedAlbums = 0;
  let migratedPhotos = 0;
  let skippedAlbums = 0;

  for (const album of params.albums) {
    const safeAlbumId = album.id.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 100);
    const existingSnap = await getDoc(doc(db, 'albums', safeAlbumId));
    if (existingSnap.exists()) {
      skippedAlbums += 1;
      continue;
    }

    params.onProgress?.(`Migrating album "${album.name}"...`);

    let coverUrl = album.coverUrl;
    let coverStoragePath: string | undefined;

    if (album.coverUrl.startsWith('data:') || album.coverUrl.startsWith('/')) {
      const { blob, mimeType } = await fetchAssetAsBlob(album.coverUrl);
      const ext = mimeType.includes('png') ? 'png' : 'jpg';
      coverStoragePath = `albums/${safeAlbumId}/cover/migrated_cover.${ext}`;
      const coverRef = ref(storage, coverStoragePath);
      await uploadBytes(coverRef, blob, {
        contentType: mimeType,
        cacheControl: 'public,max-age=31536000',
      });
      coverUrl = await getDownloadURL(coverRef);
    }

    await createCloudAlbum({
      explicitId: safeAlbumId,
      name: album.name,
      coverUrl,
      coverStoragePath,
      published: album.published ?? true,
      uid: params.uid,
    });
    migratedAlbums += 1;

    for (const photo of album.photos) {
      params.onProgress?.(`Uploading "${photo.title}" (${album.name})...`);
      const { blob, mimeType } = await fetchAssetAsBlob(photo.originalUrl);
      const ext = mimeType.includes('png') ? 'png' : 'jpg';
      const file = new File([blob], `${sanitizeStorageFileName(photo.title)}.${ext}`, {
        type: mimeType,
      });
      await uploadCloudPhotos({
        albumId: safeAlbumId,
        category: photo.category,
        files: [file],
        published: album.published ?? true,
        uid: params.uid,
      });
      migratedPhotos += 1;
    }
  }

  return { migratedAlbums, migratedPhotos, skippedAlbums };
}
