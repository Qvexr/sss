/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AdminDashboardView } from './AdminDashboardView';
import { AdminLoginView } from './AdminLoginView';
import { AlbumView } from './AlbumView';
import { HomeView } from './HomeView';
import { Lightbox } from './Lightbox';
import { SEED_ALBUMS } from './seedAlbums';
import {
  auth,
  googleProvider,
  isPermissionOrRulesError,
  testConnection,
} from './firebase';
import {
  addCloudPhotoUrls,
  checkIsAdmin,
  createCloudAlbum,
  deleteCloudAlbum,
  deleteCloudPhoto,
  fetchCloudAlbums,
  migrateLocalAlbumsToCloud,
  renameCloudAlbum,
  setCloudAlbumCoverFromUrl,
  uploadCloudAlbumCover,
  uploadCloudPhotos,
} from './firebaseArchive';
import type {
  AdminSession,
  Album,
  AppView,
  DataSourceMode,
  PhotoCategory,
  PhotoItem,
  SiteSettings,
} from './archiveTypes';
import {
  DAY_ONE_ALBUM_ID,
  DEFAULT_COVER_FALLBACK,
  ZEROTH_ALBUM_ID,
  addPhotosToAlbumRecord,
  createAlbumRecord,
  createPhotoFromUrl,
  deleteAlbumRecord,
  deletePhotoFromAlbumRecord,
  detectAlbumIdFromPhotoName,
  generateId,
  loadArchiveFromStorage,
  loadLocalArchive,
  renameAlbumRecord,
  saveArchiveToStorage,
  titleFromImageUrl,
  updateAlbumCoverRecord,
} from './archive';
import { stripFileExtension } from './imageProcessing';
import { loadSiteSettings, saveSiteSettings } from './siteContent';

interface LightboxState {
  albumName: string;
  categoryLabel: string;
  photos: PhotoItem[];
  index: number;
}

const EMPTY_SESSION: AdminSession = {
  authenticated: false,
  isAuthorizedAdmin: false,
  uid: '',
  email: '',
  displayName: '',
  emailVerified: false,
};

const PLACEHOLDER_COVERS = new Set([
  '/cover_monsoon_goa_1797699900321.jpg',
  '/cover_kyoto_quiet_1797699900479.jpg',
  '/cover_sunday_mornings_1797699900420.jpg',
  '',
]);

/** Compress phone image lightly ONLY for localStorage fallback mode when Firebase isn't connected. */
function fileToCompactDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round(img.naturalWidth * ratio));
        const height = Math.max(1, Math.round(img.naturalHeight * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export default function App() {
  const [albums, setAlbums] = useState<Album[]>(() => loadArchiveFromStorage(SEED_ALBUMS));
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => loadSiteSettings());
  const [dataMode, setDataMode] = useState<DataSourceMode>('local-preview');
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminSession, setAdminSession] = useState<AdminSession>(EMPTY_SESSION);

  const [view, setView] = useState<AppView>('home');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAdminSession(EMPTY_SESSION);
        setAuthReady(true);
        return;
      }
      const isAuthorized = await checkIsAdmin(user.uid, user.email, user.emailVerified);
      setAdminSession({
        authenticated: true,
        isAuthorizedAdmin: isAuthorized,
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? '',
        emailVerified: user.emailVerified,
      });
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (siteSettings.homeTitle.trim()) {
      document.title = siteSettings.homeTitle.trim();
    }
  }, [siteSettings.homeTitle]);

  const refreshAlbums = useCallback(async (includeUnpublished: boolean) => {
    try {
      const cloudAlbums = await fetchCloudAlbums(includeUnpublished);
      setDataMode('cloud');
      if (cloudAlbums.length > 0) {
        setAlbums(cloudAlbums);
        setCloudNotice(null);
      } else {
        setAlbums(SEED_ALBUMS);
        setCloudNotice(
          includeUnpublished
            ? 'cloud connected — add photos to "day one" and "zeroth" below, or click sync to cloud.'
            : null
        );
      }
    } catch (error) {
      if (isPermissionOrRulesError(error)) {
        setDataMode('local-preview');
        setCloudNotice(
          'changes are saving right in this browser for now (you can upload photos from your phone or paste URLs immediately).'
        );
        setAlbums(loadArchiveFromStorage(SEED_ALBUMS));
      } else {
        console.error('Failed loading albums from Firestore:', error);
      }
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void refreshAlbums(adminSession.isAuthorizedAdmin);
  }, [authReady, adminSession.isAuthorizedAdmin, refreshAlbums]);

  const persistLocalAlbums = useCallback((next: Album[]) => {
    setAlbums(next);
    const res = saveArchiveToStorage(next);
    if (!res.ok) {
      throw new Error(res.error || 'Could not save albums.');
    }
  }, []);

  const activeAlbum = useMemo(
    () => albums.find((album) => album.id === selectedAlbumId) ?? null,
    [albums, selectedAlbumId]
  );

  const visibleAlbums = useMemo(
    () => (adminSession.isAuthorizedAdmin ? albums : albums.filter((a) => a.published)),
    [adminSession.isAuthorizedAdmin, albums]
  );

  const localArchiveCandidate = useMemo(() => {
    return loadLocalArchive() ?? SEED_ALBUMS;
  }, []);

  const handleNavigate = useCallback((nextView: AppView) => {
    setView(nextView);
    setLightbox(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenAlbum = useCallback((albumId: string) => {
    setSelectedAlbumId(albumId);
    setView('album');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenPhoto = useCallback(
    (photos: PhotoItem[], index: number, label: string) => {
      if (!activeAlbum) return;
      setLightbox({
        albumName: activeAlbum.name,
        categoryLabel: label,
        photos,
        index,
      });
    },
    [activeAlbum]
  );

  const handleSaveSiteSettings = useCallback((next: SiteSettings) => {
    const res = saveSiteSettings(next);
    if (res.ok) setSiteSettings(next);
    return res;
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setView('home');
  }, []);

  const handleCreateAlbum = useCallback(
    async (name: string): Promise<string> => {
      if (dataMode === 'cloud') {
        const created = await createCloudAlbum({
          name,
          coverUrl: DEFAULT_COVER_FALLBACK,
          published: true,
          uid: adminSession.uid,
        });
        setAlbums((prev) => [created, ...prev]);
        return created.id;
      }
      const next = createAlbumRecord(albums, name, DEFAULT_COVER_FALLBACK, undefined, true);
      persistLocalAlbums(next);
      return next[0].id;
    },
    [adminSession.uid, albums, dataMode, persistLocalAlbums]
  );

  const handleRenameAlbum = useCallback(
    async (albumId: string, newName: string) => {
      if (dataMode === 'cloud') {
        await renameCloudAlbum(albumId, newName);
        setAlbums((prev) => prev.map((a) => (a.id === albumId ? { ...a, name: newName } : a)));
        return;
      }
      persistLocalAlbums(renameAlbumRecord(albums, albumId, newName));
    },
    [albums, dataMode, persistLocalAlbums]
  );

  const handleUpdateCoverFile = useCallback(
    async (albumId: string, file: File) => {
      if (dataMode === 'cloud') {
        const target = albums.find((a) => a.id === albumId);
        const { coverUrl, coverStoragePath } = await uploadCloudAlbumCover(
          albumId,
          file,
          target?.coverStoragePath
        );
        setAlbums((prev) =>
          prev.map((a) => (a.id === albumId ? { ...a, coverUrl, coverStoragePath } : a))
        );
        return;
      }
      const dataUrl = await fileToCompactDataUrl(file, 960, 0.84);
      persistLocalAlbums(updateAlbumCoverRecord(albums, albumId, dataUrl));
    },
    [albums, dataMode, persistLocalAlbums]
  );

  const handleUpdateCoverUrl = useCallback(
    async (albumId: string, url: string) => {
      if (dataMode === 'cloud') {
        await setCloudAlbumCoverFromUrl(albumId, url);
        setAlbums((prev) => prev.map((a) => (a.id === albumId ? { ...a, coverUrl: url } : a)));
        return;
      }
      persistLocalAlbums(updateAlbumCoverRecord(albums, albumId, url));
    },
    [albums, dataMode, persistLocalAlbums]
  );

  const handleSetCoverFromPhoto = useCallback(
    async (albumId: string, photo: PhotoItem) => {
      await handleUpdateCoverUrl(albumId, photo.originalUrl);
    },
    [handleUpdateCoverUrl]
  );

  const handleDeleteAlbum = useCallback(
    async (album: Album) => {
      if (dataMode === 'cloud') {
        await deleteCloudAlbum(album);
        setAlbums((prev) => prev.filter((a) => a.id !== album.id));
      } else {
        persistLocalAlbums(deleteAlbumRecord(albums, album.id));
      }
      setSelectedAlbumId((prevId) => (prevId === album.id ? null : prevId));
    },
    [albums, dataMode, persistLocalAlbums]
  );

  const resolveTargetAlbumId = useCallback(
    (fallbackAlbumId: string, nameOrUrl: string, autoSortByNumber: boolean): string => {
      if (!autoSortByNumber) return fallbackAlbumId;
      const detected = detectAlbumIdFromPhotoName(nameOrUrl);
      if (detected && albums.some((a) => a.id === detected)) {
        return detected;
      }
      return fallbackAlbumId;
    },
    [albums]
  );

  const handleUploadPhotos = useCallback(
    async (
      album: Album,
      category: PhotoCategory,
      files: File[],
      autoSortByNumber: boolean,
      onProgress: (message: string) => void
    ): Promise<{ count: number; dayOne: number; zeroth: number }> => {
      const grouped = new Map<string, File[]>();
      let dayOne = 0;
      let zeroth = 0;

      for (const file of files) {
        const targetId = resolveTargetAlbumId(album.id, file.name, autoSortByNumber);
        if (autoSortByNumber && targetId === DAY_ONE_ALBUM_ID) dayOne += 1;
        if (autoSortByNumber && targetId === ZEROTH_ALBUM_ID) zeroth += 1;
        const list = grouped.get(targetId) ?? [];
        list.push(file);
        grouped.set(targetId, list);
      }

      if (dataMode === 'cloud') {
        let totalUploaded = 0;
        const updatedMap = new Map<string, PhotoItem[]>();
        const newCovers = new Map<string, string>();

        for (const [targetId, targetFiles] of grouped.entries()) {
          const targetAlbum = albums.find((a) => a.id === targetId) ?? album;
          const uploaded = await uploadCloudPhotos({
            albumId: targetId,
            category,
            files: targetFiles,
            published: true,
            uid: adminSession.uid,
            onProgress: (current, total, filename) => {
              onProgress(`uploading ${current} of ${total} to "${targetAlbum.name}": ${filename}...`);
            },
          });
          totalUploaded += uploaded.length;
          updatedMap.set(targetId, uploaded);

          if (uploaded[0] && PLACEHOLDER_COVERS.has(targetAlbum.coverUrl)) {
            await setCloudAlbumCoverFromUrl(targetId, uploaded[0].originalUrl);
            newCovers.set(targetId, uploaded[0].originalUrl);
          }
        }

        setAlbums((prev) =>
          prev.map((a) => {
            const added = updatedMap.get(a.id);
            if (!added) return a;
            const nextPhotos = [...added, ...a.photos];
            return {
              ...a,
              coverUrl: newCovers.get(a.id) ?? a.coverUrl,
              photos: nextPhotos,
              digicamCount: nextPhotos.filter((p) => p.category === 'DIGICAM').length,
              phoneCount: nextPhotos.filter((p) => p.category === 'PHONE').length,
            };
          })
        );

        return { count: totalUploaded, dayOne, zeroth };
      }

      // Browser fallback mode when Firebase rules aren't deployed yet
      let nextAlbums = [...albums];
      let totalAdded = 0;
      for (const [targetId, targetFiles] of grouped.entries()) {
        const addedItems: PhotoItem[] = [];
        for (let i = 0; i < targetFiles.length; i += 1) {
          const file = targetFiles[i];
          onProgress(`adding ${i + 1} of ${targetFiles.length}: ${file.name}...`);
          const dataUrl = await fileToCompactDataUrl(file);
          addedItems.push({
            id: generateId(category.toLowerCase()),
            albumId: targetId,
            category,
            title: stripFileExtension(file.name).slice(0, 120),
            thumbnailUrl: dataUrl,
            originalUrl: dataUrl,
            published: true,
            createdAt: new Date().toISOString(),
          });
          totalAdded += 1;
        }
        nextAlbums = addPhotosToAlbumRecord(nextAlbums, targetId, addedItems);
        const currentTarget = nextAlbums.find((a) => a.id === targetId);
        if (currentTarget && addedItems[0] && PLACEHOLDER_COVERS.has(currentTarget.coverUrl)) {
          nextAlbums = updateAlbumCoverRecord(nextAlbums, targetId, addedItems[0].originalUrl);
        }
      }

      persistLocalAlbums(nextAlbums);
      return { count: totalAdded, dayOne, zeroth };
    },
    [adminSession.uid, albums, dataMode, persistLocalAlbums, resolveTargetAlbumId]
  );

  const handleAddPhotoUrls = useCallback(
    async (
      album: Album,
      category: PhotoCategory,
      urls: string[],
      autoSortByNumber: boolean
    ): Promise<{ count: number; dayOne: number; zeroth: number }> => {
      const grouped = new Map<string, string[]>();
      let dayOne = 0;
      let zeroth = 0;

      for (const url of urls) {
        const targetId = resolveTargetAlbumId(album.id, url, autoSortByNumber);
        if (autoSortByNumber && targetId === DAY_ONE_ALBUM_ID) dayOne += 1;
        if (autoSortByNumber && targetId === ZEROTH_ALBUM_ID) zeroth += 1;
        const list = grouped.get(targetId) ?? [];
        list.push(url);
        grouped.set(targetId, list);
      }

      if (dataMode === 'cloud') {
        let totalAdded = 0;
        const updatedMap = new Map<string, PhotoItem[]>();
        const newCovers = new Map<string, string>();

        for (const [targetId, targetUrls] of grouped.entries()) {
          const targetAlbum = albums.find((a) => a.id === targetId) ?? album;
          const added = await addCloudPhotoUrls({
            albumId: targetId,
            category,
            items: targetUrls.map((url, idx) => ({
              url,
              title: titleFromImageUrl(url, idx),
            })),
            published: true,
            uid: adminSession.uid,
          });
          totalAdded += added.length;
          updatedMap.set(targetId, added);

          if (added[0] && PLACEHOLDER_COVERS.has(targetAlbum.coverUrl)) {
            await setCloudAlbumCoverFromUrl(targetId, added[0].originalUrl);
            newCovers.set(targetId, added[0].originalUrl);
          }
        }

        setAlbums((prev) =>
          prev.map((a) => {
            const added = updatedMap.get(a.id);
            if (!added) return a;
            const nextPhotos = [...added, ...a.photos];
            return {
              ...a,
              coverUrl: newCovers.get(a.id) ?? a.coverUrl,
              photos: nextPhotos,
              digicamCount: nextPhotos.filter((p) => p.category === 'DIGICAM').length,
              phoneCount: nextPhotos.filter((p) => p.category === 'PHONE').length,
            };
          })
        );

        return { count: totalAdded, dayOne, zeroth };
      }

      let nextAlbums = [...albums];
      let totalAdded = 0;
      for (const [targetId, targetUrls] of grouped.entries()) {
        const addedItems = targetUrls.map((url, idx) =>
          createPhotoFromUrl(targetId, category, url, { published: true, index: idx })
        );
        totalAdded += addedItems.length;
        nextAlbums = addPhotosToAlbumRecord(nextAlbums, targetId, addedItems);
        const currentTarget = nextAlbums.find((a) => a.id === targetId);
        if (currentTarget && addedItems[0] && PLACEHOLDER_COVERS.has(currentTarget.coverUrl)) {
          nextAlbums = updateAlbumCoverRecord(nextAlbums, targetId, addedItems[0].originalUrl);
        }
      }

      persistLocalAlbums(nextAlbums);
      return { count: totalAdded, dayOne, zeroth };
    },
    [adminSession.uid, albums, dataMode, persistLocalAlbums, resolveTargetAlbumId]
  );

  const handleDeletePhoto = useCallback(
    async (albumId: string, photo: PhotoItem) => {
      if (dataMode === 'cloud') {
        await deleteCloudPhoto(albumId, photo);
        setAlbums((prev) =>
          prev.map((a) => {
            if (a.id !== albumId) return a;
            const nextPhotos = a.photos.filter((p) => p.id !== photo.id);
            return {
              ...a,
              photos: nextPhotos,
              digicamCount: nextPhotos.filter((p) => p.category === 'DIGICAM').length,
              phoneCount: nextPhotos.filter((p) => p.category === 'PHONE').length,
            };
          })
        );
        return;
      }
      persistLocalAlbums(deletePhotoFromAlbumRecord(albums, albumId, photo.id));
    },
    [albums, dataMode, persistLocalAlbums]
  );

  const handleMigrateLocalArchive = useCallback(
    async (onProgress: (message: string) => void): Promise<string> => {
      const result = await migrateLocalAlbumsToCloud({
        albums: localArchiveCandidate,
        uid: adminSession.uid,
        onProgress,
      });
      await refreshAlbums(true);
      return `synced ${result.migratedAlbums} album(s) and ${result.migratedPhotos} photo(s) to firebase (${result.skippedAlbums} already existed).`;
    },
    [adminSession.uid, localArchiveCandidate, refreshAlbums]
  );

  return (
    <div className="min-h-screen text-[#5c498c]">
      {view === 'home' && (
        <HomeView
          settings={siteSettings}
          albums={visibleAlbums}
          onOpenAlbum={handleOpenAlbum}
          onOpenAdmin={() => handleNavigate('admin')}
        />
      )}

      {view === 'album' && activeAlbum && (activeAlbum.published || adminSession.isAuthorizedAdmin) && (
        <AlbumView
          album={activeAlbum}
          onBack={() => handleNavigate('home')}
          onOpenAdmin={() => handleNavigate('admin')}
          onOpenPhoto={handleOpenPhoto}
        />
      )}

      {view === 'album' && (!activeAlbum || (!activeAlbum.published && !adminSession.isAuthorizedAdmin)) && (
        <HomeView
          settings={siteSettings}
          albums={visibleAlbums}
          onOpenAlbum={handleOpenAlbum}
          onOpenAdmin={() => handleNavigate('admin')}
        />
      )}

      {view === 'admin' && !adminSession.isAuthorizedAdmin && (
        <AdminLoginView
          session={adminSession}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onCancel={() => handleNavigate('home')}
        />
      )}

      {view === 'admin' && adminSession.isAuthorizedAdmin && (
        <AdminDashboardView
          adminEmail={adminSession.email}
          albums={albums}
          siteSettings={siteSettings}
          dataMode={dataMode}
          cloudNotice={cloudNotice}
          hasLocalArchiveToMigrate={localArchiveCandidate.length > 0}
          onSaveSiteSettings={handleSaveSiteSettings}
          onCreateAlbum={handleCreateAlbum}
          onRenameAlbum={handleRenameAlbum}
          onUpdateCoverFile={handleUpdateCoverFile}
          onUpdateCoverUrl={handleUpdateCoverUrl}
          onSetCoverFromPhoto={handleSetCoverFromPhoto}
          onDeleteAlbum={handleDeleteAlbum}
          onUploadPhotos={handleUploadPhotos}
          onAddPhotoUrls={handleAddPhotoUrls}
          onDeletePhoto={handleDeletePhoto}
          onMigrateLocalArchive={handleMigrateLocalArchive}
          onViewAlbumPublic={handleOpenAlbum}
          onBackHome={() => handleNavigate('home')}
          onSignOut={handleSignOut}
        />
      )}

      {lightbox && (
        <Lightbox
          albumName={lightbox.albumName}
          category={lightbox.categoryLabel}
          photos={lightbox.photos}
          currentIndex={lightbox.index}
          onChangeIndex={(nextIndex) =>
            setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
