import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  addPhotos,
  createAlbum,
  deleteAlbum,
  deletePhoto,
  fetchAdminOverview,
  fetchAuthStatus,
  loginAdmin,
  logoutAdmin,
  reorderAlbums,
  reorderPhotos,
  setupAdminPassword,
  updateAlbum,
  updatePhoto,
  updateSpotifyUrl,
} from './api.ts';
import type {
  AlbumSummary,
  AuthStatusResponse,
  Photo,
  PhotoCategory,
} from './types.ts';
import {
  isSafeHttpUrl,
  parseBulkUrls,
  parseSpotifyPlaylistUrl,
  validateImageUrl,
} from './urls.ts';

import WebsiteStudio from './WebsiteStudio.tsx';

interface AdminProps {
  onNavigateHome: () => void;
  onOpenPublishedAlbum: (slug: string) => void;
  onArchiveChanged: () => void;
  onStudioChanged?: () => void;
  hasSpotifyBar?: boolean;
}

function Thumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || !isSafeHttpUrl(src) || failed) {
    return (
      <div className="flex h-16 w-20 shrink-0 items-center justify-center border border-[#023e8a]/50 bg-[#ade8f4]/35 text-[10px] text-[#023e8a]/75">
        {!src ? 'none' : 'broken'}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-16 w-20 shrink-0 border border-[#023e8a]/50 bg-[#ade8f4]/35 object-cover"
    />
  );
}

export default function Admin({
  onNavigateHome,
  onOpenPublishedAlbum,
  onArchiveChanged,
  onStudioChanged,
  hasSpotifyBar = false,
}: AdminProps) {
  const [activeTab, setActiveTab] = useState<'archive' | 'studio'>('archive');
  const [auth, setAuth] = useState<AuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loginUsername, setLoginUsername] = useState('sugumwah');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [spotifyInput, setSpotifyInput] = useState('');
  const [savedSpotifyEmbed, setSavedSpotifyEmbed] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessages, setWarningMessages] = useState<string[]>([]);

  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumCover, setNewAlbumCover] = useState('');
  const [newAlbumPublished, setNewAlbumPublished] = useState(true);

  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [editAlbumTitle, setEditAlbumTitle] = useState('');
  const [editAlbumCover, setEditAlbumCover] = useState('');

  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [photoCategoryFilter, setPhotoCategoryFilter] = useState<PhotoCategory>('DIGICAM');
  const [bulkUrlsText, setBulkUrlsText] = useState('');
  const [singleCaption, setSingleCaption] = useState('');

  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editPhotoCategory, setEditPhotoCategory] = useState<PhotoCategory>('DIGICAM');
  const [editPhotoCaption, setEditPhotoCaption] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<
    | { type: 'album'; id: string; label: string }
    | { type: 'photo'; id: string; label: string }
    | null
  >(null);

  const [previewMode, setPreviewMode] = useState(false);
  const [previewCategory, setPreviewCategory] = useState<PhotoCategory>('DIGICAM');

  const clearFlash = () => {
    setStatusMessage(null);
    setErrorMessage(null);
    setWarningMessages([]);
  };

  const loadOverview = useCallback(async () => {
    setDataLoading(true);
    try {
      const data = await fetchAdminOverview();
      setAlbums(data.albums);
      setPhotos(data.photos);
      setSpotifyInput(data.spotifyPlaylistUrl);
      setSavedSpotifyEmbed(data.spotifyEmbedUrl);
      setSelectedAlbumId((prev) =>
        prev && data.albums.some((a) => a.id === prev) ? prev : data.albums[0]?.id ?? null
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const status = await fetchAuthStatus();
      setAuth(status);
      setLoginUsername(status.expectedUsername || 'sugumwah');
      if (status.authenticated) {
        await loadOverview();
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to check auth status.');
    } finally {
      setAuthLoading(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (auth?.needsSetup) {
        if (loginPassword !== setupConfirm) {
          throw new Error('Passwords do not match.');
        }
        await setupAdminPassword(loginUsername, loginPassword);
      } else {
        await loginAdmin(loginUsername, loginPassword);
      }
      setLoginPassword('');
      setSetupConfirm('');
      await checkAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    clearFlash();
    try {
      await logoutAdmin();
    } finally {
      setAlbums([]);
      setPhotos([]);
      setPreviewMode(false);
      setActiveTab('archive');
      await checkAuth();
    }
  };

  const handleCreateAlbum = async (e: FormEvent) => {
    e.preventDefault();
    clearFlash();
    try {
      const res = await createAlbum({
        title: newAlbumTitle,
        coverUrl: newAlbumCover,
        published: newAlbumPublished,
      });
      setNewAlbumTitle('');
      setNewAlbumCover('');
      setStatusMessage(`Created album "${res.album.title}".`);
      if (res.warning) setWarningMessages([res.warning]);
      setSelectedAlbumId(res.album.id);
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create album.');
    }
  };

  const handleSaveAlbumEdit = async (id: string) => {
    clearFlash();
    try {
      const res = await updateAlbum(id, {
        title: editAlbumTitle,
        coverUrl: editAlbumCover,
      });
      setEditingAlbumId(null);
      setStatusMessage('Album saved.');
      if (res.warning) setWarningMessages([res.warning]);
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update album.');
    }
  };

  const handleTogglePublish = async (album: AlbumSummary) => {
    clearFlash();
    try {
      await updateAlbum(album.id, { published: !album.published });
      setStatusMessage(
        !album.published
          ? `Published "${album.title}".`
          : `Unpublished "${album.title}".`
      );
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to change publish state.');
    }
  };

  const handleMoveAlbum = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= albums.length) return;
    clearFlash();
    const reordered = [...albums];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setAlbums(reordered);
    try {
      await reorderAlbums(reordered.map((a) => a.id));
      setStatusMessage('Album order saved.');
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reorder albums.');
      await loadOverview();
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    clearFlash();
    try {
      if (confirmDelete.type === 'album') {
        await deleteAlbum(confirmDelete.id);
        setStatusMessage(`Deleted album "${confirmDelete.label}".`);
      } else {
        await deletePhoto(confirmDelete.id);
        setStatusMessage('Deleted photo.');
      }
      setConfirmDelete(null);
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Delete failed.');
      setConfirmDelete(null);
    }
  };

  const parsedBulkUrls = useMemo(() => parseBulkUrls(bulkUrlsText), [bulkUrlsText]);
  const bulkChecks = useMemo(
    () => parsedBulkUrls.map((raw) => ({ raw, result: validateImageUrl(raw) })),
    [parsedBulkUrls]
  );

  const handleAddPhotos = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAlbumId) return;
    clearFlash();
    if (parsedBulkUrls.length === 0) {
      setErrorMessage('Paste at least one image URL.');
      return;
    }
    try {
      const res = await addPhotos(selectedAlbumId, {
        category: photoCategoryFilter,
        urls: parsedBulkUrls,
        caption: parsedBulkUrls.length === 1 ? singleCaption : '',
      });
      setBulkUrlsText('');
      setSingleCaption('');
      setStatusMessage(`Added ${res.photos.length} photo(s) to ${photoCategoryFilter}.`);
      if (res.warnings.length > 0) setWarningMessages(res.warnings);
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to add photos.');
    }
  };

  const handleSavePhotoEdit = async (id: string) => {
    clearFlash();
    try {
      const res = await updatePhoto(id, {
        imageUrl: editPhotoUrl,
        category: editPhotoCategory,
        caption: editPhotoCaption,
      });
      setEditingPhotoId(null);
      setStatusMessage('Photo updated.');
      if (res.warning) setWarningMessages([res.warning]);
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update photo.');
    }
  };

  const selectedAlbum = albums.find((a) => a.id === selectedAlbumId) || null;
  const visiblePhotos = useMemo(
    () =>
      photos.filter(
        (p) => p.albumId === selectedAlbumId && p.category === photoCategoryFilter
      ),
    [photos, selectedAlbumId, photoCategoryFilter]
  );

  const previewPhotos = useMemo(
    () =>
      photos.filter(
        (p) => p.albumId === selectedAlbumId && p.category === previewCategory
      ),
    [photos, selectedAlbumId, previewCategory]
  );

  const handleMovePhoto = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= visiblePhotos.length) return;
    clearFlash();
    const reordered = [...visiblePhotos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    try {
      await reorderPhotos(reordered.map((p) => p.id));
      setStatusMessage('Photo order saved.');
      await loadOverview();
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reorder photos.');
    }
  };

  const spotifyCheck = useMemo(() => parseSpotifyPlaylistUrl(spotifyInput), [spotifyInput]);
  const newCoverCheck = useMemo(
    () => (newAlbumCover.trim() ? validateImageUrl(newAlbumCover) : null),
    [newAlbumCover]
  );
  const editCoverCheck = useMemo(
    () => (editAlbumCover.trim() ? validateImageUrl(editAlbumCover) : null),
    [editAlbumCover]
  );

  const handleSaveSpotify = async (e: FormEvent) => {
    e.preventDefault();
    clearFlash();
    try {
      const res = await updateSpotifyUrl(spotifyInput);
      setSpotifyInput(res.spotifyPlaylistUrl);
      setSavedSpotifyEmbed(res.spotifyEmbedUrl);
      setStatusMessage(
        res.spotifyPlaylistUrl ? 'Spotify playlist saved.' : 'Spotify playlist cleared.'
      );
      onArchiveChanged();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save Spotify URL.');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#f2fbfe] p-6 text-xs text-[#023e8a]/75">
        checking session...
      </div>
    );
  }

  if (!auth?.authenticated) {
    return (
      <div className="min-h-screen bg-[#f2fbfe] px-4 py-8 text-[#023e8a]">
        <div className="mx-auto max-w-sm border-2 border-[#023e8a] bg-[#fff] p-5 shadow-[4px_4px_0_#023e8a]">
          <div className="mb-4 flex items-baseline justify-between border-b-2 border-[#023e8a] pb-2">
            <h1 className="text-sm font-bold">
              {auth?.needsSetup ? 'sugumwah admin setup' : 'sugumwah admin login'}
            </h1>
            <button
              type="button"
              onClick={onNavigateHome}
              className="text-xs underline"
            >
              site
            </button>
          </div>

          {auth?.needsSetup && (
            <p className="mb-3 border border-[#023e8a]/40 bg-[#f2fbfe] p-2 text-[11px] text-[#023e8a]/85">
              No ADMIN_PASSWORD environment secret is set yet. Create the initial password for{' '}
              <strong>{auth.expectedUsername}</strong> below (hashed with PBKDF2-SHA256 in the
              database). Setting ADMIN_PASSWORD in your environment overrides this.
            </p>
          )}

          {authError && (
            <div className="mb-3 border border-[#900] bg-[#fff5f5] p-2 text-xs text-[#900]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div>
              <label htmlFor="admin-username" className="mb-1 block text-xs">
                username
              </label>
              <input
                id="admin-username"
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                autoComplete="username"
                required
                className="w-full border border-[#023e8a] bg-[#fff] px-2 py-1.5 text-xs"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1 block text-xs">
                password
              </label>
              <input
                id="admin-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                autoComplete={auth?.needsSetup ? 'new-password' : 'current-password'}
                required
                className="w-full border border-[#023e8a] bg-[#fff] px-2 py-1.5 text-xs"
              />
            </div>

            {auth?.needsSetup && (
              <div>
                <label htmlFor="admin-password-confirm" className="mb-1 block text-xs">
                  confirm password (min 8 chars)
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                  className="w-full border border-[#023e8a] bg-[#fff] px-2 py-1.5 text-xs"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full border-2 border-[#023e8a] bg-[#023e8a] px-3 py-1.5 text-xs text-[#f2fbfe] hover:bg-[#00b4d8] hover:text-[#023e8a] disabled:opacity-50"
            >
              {authSubmitting
                ? 'working...'
                : auth?.needsSetup
                  ? 'save password & enter'
                  : 'log in'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-[#f2fbfe] text-[#023e8a] ${hasSpotifyBar ? 'pb-28' : 'pb-16'}`}>
      <header className="border-b-2 border-[#023e8a] bg-[#ade8f4] px-4 py-3">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-3">
            <h1 className="text-sm font-bold text-[#023e8a]">sugumwah admin</h1>
            <span className="text-[11px] text-[#023e8a]/80">signed in as {auth.username}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeTab === 'archive' && (
              <button
                type="button"
                onClick={() => setPreviewMode((v) => !v)}
                className={`border border-[#023e8a] px-2.5 py-1 ${
                  previewMode ? 'bg-[#023e8a] text-[#f2fbfe]' : 'bg-[#fff] text-[#023e8a] hover:bg-[#f2fbfe]'
                }`}
              >
                {previewMode ? 'exit preview' : 'preview changes'}
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateHome}
              className="border border-[#023e8a] bg-[#fff] px-2.5 py-1 text-[#023e8a] hover:bg-[#f2fbfe]"
            >
              view public site
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="border border-[#023e8a] bg-[#fff] px-2.5 py-1 text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
            >
              logout
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Admin sections"
        className="border-b-2 border-[#023e8a] bg-[#d4f4fb] px-4"
      >
        <div className="mx-auto flex max-w-[1520px] items-center gap-1 pt-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`border-2 border-b-0 border-[#023e8a] px-3.5 py-1.5 font-semibold ${
              activeTab === 'archive'
                ? 'bg-[#f2fbfe] text-[#023e8a]'
                : 'bg-[#ade8f4]/70 text-[#023e8a]/75 hover:bg-[#ade8f4]'
            }`}
          >
            Archive Manager
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`border-2 border-b-0 border-[#023e8a] px-3.5 py-1.5 font-semibold ${
              activeTab === 'studio'
                ? 'bg-[#f2fbfe] text-[#023e8a]'
                : 'bg-[#ade8f4]/70 text-[#023e8a]/75 hover:bg-[#ade8f4]'
            }`}
          >
            Website Studio
          </button>
        </div>
      </nav>

      {activeTab === 'studio' ? (
        <main className="mx-auto max-w-[1580px] px-3 py-4">
          <WebsiteStudio
            albums={albums.filter((a) => a.published)}
            spotifyEmbedUrl={savedSpotifyEmbed}
            onPublishedChange={() => onStudioChanged?.()}
          />
        </main>
      ) : (
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-5">
        {statusMessage && (
          <div className="border border-[#023e8a] bg-[#eef7ee] p-2.5 text-xs text-[#143d14]">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="border border-[#900] bg-[#fff5f5] p-2.5 text-xs text-[#900]">
            {errorMessage}
          </div>
        )}
        {warningMessages.length > 0 && (
          <div className="border border-[#996600] bg-[#fff9e6] p-2.5 text-xs text-[#664400]">
            <p className="font-bold">URL warnings:</p>
            <ul className="mt-1 list-disc pl-4">
              {warningMessages.map((w, i) => (
                <li key={i} className="break-all">
                  {w}
                </li>
              ))}
            </ul>
          </div>
        )}

        {confirmDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/60 p-4">
            <div className="w-full max-w-sm border border-[#023e8a] bg-[#fff] p-4 text-xs">
              <p className="font-bold">confirm deletion</p>
              <p className="mt-2 break-all text-[#333]">
                permanently delete {confirmDelete.type}{' '}
                <strong>{confirmDelete.label}</strong>
                {confirmDelete.type === 'album' ? ' and all of its photos' : ''}?
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="border border-[#023e8a] px-3 py-1"
                >
                  cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="border border-[#900] bg-[#900] px-3 py-1 text-[#fff]"
                >
                  delete
                </button>
              </div>
            </div>
          </div>
        )}

        {dataLoading && <p className="text-xs text-[#555]">refreshing data...</p>}

        {previewMode && (
          <section className="space-y-4 border-2 border-[#023e8a] bg-[#f2fbfe] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#023e8a] pb-2">
              <span className="text-xs font-bold">
                preview mode (shows drafts &amp; published items)
              </span>
              {selectedAlbum && (
                <span className="text-[11px] text-[#555]">
                  selected album: {selectedAlbum.title} (
                  {selectedAlbum.published ? 'published' : 'draft'})
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {albums.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAlbumId(a.id)}
                  className={`border p-1.5 text-left text-xs ${
                    a.id === selectedAlbumId
                      ? 'border-[#023e8a] bg-[#ade8f4]/60'
                      : 'border-[#999] bg-[#fff]'
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden border border-[#023e8a]/35 bg-[#ade8f4]/30">
                    {a.coverUrl && isSafeHttpUrl(a.coverUrl) ? (
                      <img
                        src={a.coverUrl}
                        alt={a.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-[#666]">
                        [no cover]
                      </div>
                    )}
                  </div>
                  <div className="mt-1 truncate font-bold">{a.title}</div>
                  <div className="text-[10px] text-[#023e8a]/75">
                    {a.published ? 'published' : 'draft'}, {a.photoCount} photos
                  </div>
                </button>
              ))}
            </div>

            {selectedAlbum && (
              <div className="border-t border-[#999] pt-3">
                <div className="mb-2 flex items-center gap-2">
                  {(['DIGICAM', 'PHONE'] as PhotoCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPreviewCategory(cat)}
                      className={`border border-[#023e8a] px-2.5 py-1 text-xs ${
                        previewCategory === cat ? 'bg-[#023e8a] text-[#f2fbfe]' : 'bg-[#fff]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                {previewPhotos.length === 0 ? (
                  <p className="text-xs text-[#555]">no photos in {previewCategory}.</p>
                ) : (
                  <div className="columns-2 gap-3 sm:columns-3">
                    {previewPhotos.map((p) => (
                      <div
                        key={p.id}
                        className="mb-3 break-inside-avoid border border-[#999] bg-[#fff] p-1"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.caption || p.category}
                          loading="lazy"
                          className="block h-auto w-full"
                        />
                        {p.caption && (
                          <div className="px-1 pt-1 text-[10px] text-[#444]">{p.caption}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {savedSpotifyEmbed && (
              <div className="border-t border-[#999] pt-3">
                <p className="mb-1 text-[11px] font-bold">Spotify bar preview</p>
                <iframe
                  title="Spotify Preview"
                  src={savedSpotifyEmbed}
                  width="100%"
                  height="80"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                />
              </div>
            )}
          </section>
        )}

        {/* Spotify Settings */}
        <section className="border-2 border-[#023e8a] bg-[#fff] p-4">
          <h2 className="mb-2 text-xs font-bold text-[#023e8a]">Spotify playlist URL</h2>
          <form onSubmit={handleSaveSpotify} className="space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={spotifyInput}
                onChange={(e) => setSpotifyInput(e.target.value)}
                placeholder="https://open.spotify.com/playlist/..."
                className="flex-1 border border-[#023e8a] px-2 py-1.5 text-xs text-[#023e8a]"
              />
              <button
                type="submit"
                className="border border-[#023e8a] bg-[#023e8a] px-3 py-1.5 text-xs text-[#f2fbfe] hover:bg-[#00b4d8] hover:text-[#023e8a]"
              >
                save playlist
              </button>
              <button
                type="button"
                onClick={async () => {
                  setSpotifyInput('');
                  clearFlash();
                  try {
                    await updateSpotifyUrl('');
                    setSavedSpotifyEmbed(null);
                    setStatusMessage('Spotify playlist cleared.');
                    onArchiveChanged();
                  } catch (err) {
                    setErrorMessage(err instanceof Error ? err.message : 'Clear failed.');
                  }
                }}
                className="border border-[#023e8a] px-3 py-1.5 text-xs"
              >
                clear
              </button>
            </div>
            {!spotifyCheck.valid && (
              <p className="text-[11px] text-[#900]">{spotifyCheck.error}</p>
            )}
            {savedSpotifyEmbed && (
              <iframe
                title="Current Spotify Playlist"
                src={savedSpotifyEmbed}
                width="100%"
                height="80"
                frameBorder="0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                className="mt-2 block"
              />
            )}
          </form>
        </section>

        {/* Albums Management */}
        <section className="border-2 border-[#023e8a] bg-[#fff] p-4">
          <h2 className="mb-3 text-xs font-bold text-[#023e8a]">Albums ({albums.length})</h2>

          <form
            onSubmit={handleCreateAlbum}
            className="mb-4 grid grid-cols-1 gap-2 border-b border-[#ade8f4] pb-4 md:grid-cols-12"
          >
            <input
              type="text"
              value={newAlbumTitle}
              onChange={(e) => setNewAlbumTitle(e.target.value)}
              placeholder="new album title"
              required
              className="border border-[#023e8a] px-2 py-1.5 text-xs md:col-span-4"
            />
            <input
              type="url"
              value={newAlbumCover}
              onChange={(e) => setNewAlbumCover(e.target.value)}
              placeholder="cover image URL (direct https://...)"
              className="border border-[#023e8a] px-2 py-1.5 text-xs md:col-span-5"
            />
            <label className="flex items-center gap-1.5 text-xs md:col-span-1">
              <input
                type="checkbox"
                checked={newAlbumPublished}
                onChange={(e) => setNewAlbumPublished(e.target.checked)}
              />
              pub
            </label>
            <button
              type="submit"
              className="border border-[#023e8a] bg-[#023e8a] px-3 py-1.5 text-xs text-[#f2fbfe] md:col-span-2"
            >
              create album
            </button>
            {newCoverCheck && !newCoverCheck.valid && (
              <p className="text-[11px] text-[#900] md:col-span-12">{newCoverCheck.error}</p>
            )}
            {newCoverCheck && newCoverCheck.valid && newCoverCheck.warning && (
              <p className="text-[11px] text-[#664400] md:col-span-12">{newCoverCheck.warning}</p>
            )}
          </form>

          {albums.length === 0 ? (
            <p className="text-xs text-[#555]">no albums created yet.</p>
          ) : (
            <div className="space-y-2">
              {albums.map((album, index) => {
                const isEditing = editingAlbumId === album.id;
                const isSelected = selectedAlbumId === album.id;
                return (
                  <div
                    key={album.id}
                    className={`border p-2.5 text-xs ${
                      isSelected ? 'border-[#023e8a] bg-[#f2fbfe]' : 'border-[#023e8a]/35 bg-[#fff]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editAlbumTitle}
                            onChange={(e) => setEditAlbumTitle(e.target.value)}
                            placeholder="album title"
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1 text-xs"
                          />
                          <input
                            type="url"
                            value={editAlbumCover}
                            onChange={(e) => setEditAlbumCover(e.target.value)}
                            placeholder="cover image URL"
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1 text-xs"
                          />
                        </div>
                        {editCoverCheck && !editCoverCheck.valid && (
                          <p className="text-[11px] text-[#900]">{editCoverCheck.error}</p>
                        )}
                        {editCoverCheck && editCoverCheck.valid && editCoverCheck.warning && (
                          <p className="text-[11px] text-[#664400]">{editCoverCheck.warning}</p>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveAlbumEdit(album.id)}
                            className="border border-[#023e8a] bg-[#023e8a] px-2.5 py-1 text-xs text-[#f2fbfe]"
                          >
                            save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAlbumId(null)}
                            className="border border-[#023e8a] bg-[#fff] px-2.5 py-1 text-xs"
                          >
                            cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <Thumb src={album.coverUrl} alt={album.title} />
                          <div className="min-w-0">
                            <div className="truncate font-bold">{album.title}</div>
                            <div className="text-[11px] text-[#023e8a]/80">
                              {album.published ? 'published' : 'draft'}, DIGICAM{' '}
                              {album.digicamCount}, PHONE {album.phoneCount}
                            </div>
                            <div className="truncate text-[10px] text-[#777]">
                              /album/{album.slug}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMoveAlbum(index, -1)}
                            disabled={index === 0}
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1 disabled:opacity-30"
                          >
                            up
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveAlbum(index, 1)}
                            disabled={index === albums.length - 1}
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1 disabled:opacity-30"
                          >
                            down
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedAlbumId(album.id)}
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1"
                          >
                            photos
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(album)}
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1"
                          >
                            {album.published ? 'unpublish' : 'publish'}
                          </button>
                          {album.published && (
                            <button
                              type="button"
                              onClick={() => onOpenPublishedAlbum(album.slug)}
                              className="border border-[#023e8a] bg-[#fff] px-2 py-1"
                            >
                              open
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAlbumId(album.id);
                              setEditAlbumTitle(album.title);
                              setEditAlbumCover(album.coverUrl);
                            }}
                            className="border border-[#023e8a] bg-[#fff] px-2 py-1"
                          >
                            edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({ type: 'album', id: album.id, label: album.title })
                            }
                            className="border border-[#900] bg-[#fff] px-2 py-1 text-[#900]"
                          >
                            delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Photograph Management */}
        <section className="border-2 border-[#023e8a] bg-[#fff] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[#023e8a]">
              Photographs {selectedAlbum ? `in ${selectedAlbum.title}` : ''}
            </h2>
            <div className="flex gap-1.5">
              {(['DIGICAM', 'PHONE'] as PhotoCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPhotoCategoryFilter(cat)}
                  className={`border border-[#023e8a] px-2.5 py-1 text-xs ${
                    photoCategoryFilter === cat ? 'bg-[#023e8a] text-[#f2fbfe]' : 'bg-[#fff]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {!selectedAlbum ? (
            <p className="text-xs text-[#555]">create or select an album above to manage photos.</p>
          ) : (
            <>
              <form
                onSubmit={handleAddPhotos}
                className="mb-4 space-y-2 border-b border-[#023e8a]/35 pb-4"
              >
                <label htmlFor="bulk-urls" className="block text-xs">
                  Add one or multiple image URLs to <strong>{photoCategoryFilter}</strong> (one per
                  line or comma-separated)
                </label>
                <textarea
                  id="bulk-urls"
                  rows={4}
                  value={bulkUrlsText}
                  onChange={(e) => setBulkUrlsText(e.target.value)}
                  placeholder={'https://example.com/photo-1.jpg\nhttps://example.com/photo-2.webp'}
                  className="w-full border border-[#023e8a] p-2 text-xs"
                />
                {parsedBulkUrls.length === 1 && (
                  <input
                    type="text"
                    value={singleCaption}
                    onChange={(e) => setSingleCaption(e.target.value)}
                    placeholder="optional caption"
                    className="w-full border border-[#023e8a] px-2 py-1.5 text-xs"
                  />
                )}

                {bulkChecks.length > 0 && (
                  <div className="space-y-1 border border-[#023e8a]/35 bg-[#f2fbfe] p-2 text-[11px]">
                    {bulkChecks.map(({ raw, result }, i) => (
                      <div key={i} className="break-all">
                        <span
                          className={
                            !result.valid
                              ? 'font-bold text-[#900]'
                              : result.warning
                                ? 'text-[#664400]'
                                : 'text-[#143d14]'
                          }
                        >
                          {!result.valid ? '[INVALID]' : result.warning ? '[WARN]' : '[OK]'}
                        </span>{' '}
                        {raw}
                        {result.error && <span className="text-[#900]">: {result.error}</span>}
                        {result.warning && (
                          <span className="text-[#664400]">: {result.warning}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  className="border border-[#023e8a] bg-[#023e8a] px-3 py-1.5 text-xs text-[#f2fbfe]"
                >
                  add {parsedBulkUrls.length || ''} url{parsedBulkUrls.length === 1 ? '' : 's'} to{' '}
                  {photoCategoryFilter}
                </button>
              </form>

              {visiblePhotos.length === 0 ? (
                <p className="text-xs text-[#555]">
                  no photos in {selectedAlbum.title} / {photoCategoryFilter}.
                </p>
              ) : (
                <div className="space-y-2">
                  {visiblePhotos.map((photo, index) => {
                    const isEditing = editingPhotoId === photo.id;
                    return (
                      <div key={photo.id} className="border border-[#023e8a]/35 p-2 text-xs">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="url"
                              value={editPhotoUrl}
                              onChange={(e) => setEditPhotoUrl(e.target.value)}
                              className="w-full border border-[#023e8a] px-2 py-1 text-xs"
                            />
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={editPhotoCategory}
                                onChange={(e) =>
                                  setEditPhotoCategory(e.target.value as PhotoCategory)
                                }
                                className="border border-[#023e8a] bg-[#fff] px-2 py-1 text-xs"
                              >
                                <option value="DIGICAM">DIGICAM</option>
                                <option value="PHONE">PHONE</option>
                              </select>
                              <input
                                type="text"
                                value={editPhotoCaption}
                                onChange={(e) => setEditPhotoCaption(e.target.value)}
                                placeholder="caption"
                                className="flex-1 border border-[#023e8a] px-2 py-1 text-xs"
                              />
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleSavePhotoEdit(photo.id)}
                                className="border border-[#023e8a] bg-[#023e8a] px-2.5 py-1 text-[#f2fbfe]"
                              >
                                save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPhotoId(null)}
                                className="border border-[#023e8a] px-2.5 py-1"
                              >
                                cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-center gap-3">
                              <Thumb src={photo.imageUrl} alt={photo.caption || photo.category} />
                              <div className="min-w-0">
                                <div className="truncate font-mono text-[11px]">
                                  {photo.imageUrl}
                                </div>
                                {photo.caption && (
                                  <div className="text-[11px] text-[#555]">{photo.caption}</div>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleMovePhoto(index, -1)}
                                disabled={index === 0}
                                className="border border-[#023e8a] px-2 py-1 disabled:opacity-30"
                              >
                                up
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMovePhoto(index, 1)}
                                disabled={index === visiblePhotos.length - 1}
                                className="border border-[#023e8a] px-2 py-1 disabled:opacity-30"
                              >
                                down
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPhotoId(photo.id);
                                  setEditPhotoUrl(photo.imageUrl);
                                  setEditPhotoCategory(photo.category);
                                  setEditPhotoCaption(photo.caption);
                                }}
                                className="border border-[#023e8a] px-2 py-1"
                              >
                                edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    type: 'photo',
                                    id: photo.id,
                                    label: photo.imageUrl.slice(0, 60),
                                  })
                                }
                                className="border border-[#900] px-2 py-1 text-[#900]"
                              >
                                delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </main>
      )}
    </div>
  );
}
