import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  ExternalLink,
  ImagePlus,
  Link2,
  LogOut,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Album,
  DataSourceMode,
  PhotoCategory,
  PhotoItem,
  SiteSettings,
} from './archiveTypes';
import {
  DAY_ONE_ALBUM_ID,
  ZEROTH_ALBUM_ID,
  getAlbumPhotoCounts,
  isValidImageFile,
  normalizeImageUrl,
  parseBulkImageUrls,
  validateAlbumName,
  validateOriginalFileSize,
} from './archive';
import { DEFAULT_SITE_SETTINGS, parseMusicEmbed } from './siteContent';
import { ArchiveImage } from './ArchiveImage';
import { SittingBunny, TulipDuo } from './BunnyDecor';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminDashboardViewProps {
  adminEmail: string;
  albums: Album[];
  siteSettings: SiteSettings;
  dataMode: DataSourceMode;
  cloudNotice: string | null;
  hasLocalArchiveToMigrate: boolean;
  onSaveSiteSettings: (next: SiteSettings) => { ok: boolean; error?: string };
  onCreateAlbum: (name: string) => Promise<string>;
  onRenameAlbum: (albumId: string, newName: string) => Promise<void>;
  onUpdateCoverFile: (albumId: string, file: File) => Promise<void>;
  onUpdateCoverUrl: (albumId: string, url: string) => Promise<void>;
  onSetCoverFromPhoto: (albumId: string, photo: PhotoItem) => Promise<void>;
  onDeleteAlbum: (album: Album) => Promise<void>;
  onUploadPhotos: (
    album: Album,
    category: PhotoCategory,
    files: File[],
    autoSortByNumber: boolean,
    onProgress: (message: string) => void
  ) => Promise<{ count: number; dayOne: number; zeroth: number }>;
  onAddPhotoUrls: (
    album: Album,
    category: PhotoCategory,
    urls: string[],
    autoSortByNumber: boolean
  ) => Promise<{ count: number; dayOne: number; zeroth: number }>;
  onDeletePhoto: (albumId: string, photo: PhotoItem) => Promise<void>;
  onMigrateLocalArchive: (onProgress: (message: string) => void) => Promise<string>;
  onViewAlbumPublic: (albumId: string) => void;
  onBackHome: () => void;
  onSignOut: () => Promise<void>;
}

type AdminTab = 'albums' | 'settings';

type PendingDelete =
  | { type: 'album'; album: Album }
  | { type: 'photo'; albumId: string; photo: PhotoItem }
  | null;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export function AdminDashboardView({
  adminEmail,
  albums,
  siteSettings,
  dataMode,
  cloudNotice,
  hasLocalArchiveToMigrate,
  onSaveSiteSettings,
  onCreateAlbum,
  onRenameAlbum,
  onUpdateCoverFile,
  onUpdateCoverUrl,
  onSetCoverFromPhoto,
  onDeleteAlbum,
  onUploadPhotos,
  onAddPhotoUrls,
  onDeletePhoto,
  onMigrateLocalArchive,
  onViewAlbumPublic,
  onBackHome,
  onSignOut,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('albums');

  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const vinylCoverInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(albums[0]?.id ?? DAY_ONE_ALBUM_ID);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumError, setNewAlbumError] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renameSaved, setRenameSaved] = useState(false);

  const [uploadCategory, setUploadCategory] = useState<PhotoCategory>('PHONE');
  const [autoSort, setAutoSort] = useState(true);
  const [urlInput, setUrlInput] = useState('');
  const [coverUrlInput, setCoverUrlInput] = useState('');

  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const photosInputRef = useRef<HTMLInputElement | null>(null);

  const selectedAlbum = albums.find((a) => a.id === selectedAlbumId) ?? albums[0] ?? null;
  const hasBothRangeAlbums =
    albums.some((a) => a.id === DAY_ONE_ALBUM_ID) &&
    albums.some((a) => a.id === ZEROTH_ALBUM_ID);

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (selectedAlbum) {
      setSelectedAlbumId(selectedAlbum.id);
      setEditingName(selectedAlbum.name);
      setRenameError(null);
      setRenameSaved(false);
    }
  }, [selectedAlbum?.id, selectedAlbum?.name]);

  const showNotice = (message: string) => {
    setActionError(null);
    setFeedback(message);
    window.setTimeout(() => {
      setFeedback((current) => (current === message ? null : current));
    }, 5000);
  };

  const showError = (err: unknown, fallback: string) => {
    const raw = err instanceof Error ? err.message : fallback;
    setFeedback(null);
    setActionError(raw || fallback);
  };

  const handleSaveText = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onSaveSiteSettings(draftSettings);
    if (!res.ok) {
      setActionError(res.error || 'Could not save settings.');
      return;
    }
    showNotice('saved title, vinyl cover, and Spotify playlist.');
  };

  const handleVinylCoverFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !isValidImageFile(file)) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const next = { ...draftSettings, vinylCoverUrl: dataUrl };
      setDraftSettings(next);
      const res = onSaveSiteSettings(next);
      if (!res.ok) {
        setActionError(res.error || 'Image may be too large — try pasting a URL instead.');
        return;
      }
      showNotice('vinyl cover updated.');
    } catch {
      setActionError('Could not read selected image.');
    }
  };

  const handleCreateAlbumSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateAlbumName(newAlbumName);
    if (!validation.valid) {
      setNewAlbumError(validation.error || 'Please enter an album name.');
      return;
    }
    setBusyMessage('creating album...');
    try {
      const createdId = await onCreateAlbum(newAlbumName.trim());
      setSelectedAlbumId(createdId);
      setNewAlbumName('');
      setNewAlbumError(null);
      showNotice('album created.');
    } catch (err) {
      showError(err, 'Could not create album.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRenameSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedAlbum) return;
    const validation = validateAlbumName(editingName);
    if (!validation.valid) {
      setRenameError(validation.error || 'Please enter a valid album name.');
      return;
    }
    setBusyMessage('saving album name...');
    try {
      await onRenameAlbum(selectedAlbum.id, editingName.trim());
      setRenameError(null);
      setRenameSaved(true);
      showNotice('album name updated.');
      window.setTimeout(() => setRenameSaved(false), 2000);
    } catch (err) {
      showError(err, 'Could not rename album.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleCoverUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedAlbum) return;
    if (!isValidImageFile(file)) {
      setActionError('Please choose a valid image file for the cover.');
      return;
    }
    const sizeCheck = validateOriginalFileSize(file.size);
    if (!sizeCheck.valid) {
      setActionError(sizeCheck.error || 'Cover image is too large.');
      return;
    }

    setBusyMessage('updating album cover...');
    try {
      await onUpdateCoverFile(selectedAlbum.id, file);
      showNotice('album cover updated.');
    } catch (err) {
      showError(err, 'Could not update album cover.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleCoverUrlSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedAlbum) return;
    const normalized = normalizeImageUrl(coverUrlInput);
    if (!normalized) {
      setActionError('Please paste a valid image URL (https://, GitHub link, Drive link, or filename.jpg).');
      return;
    }
    setBusyMessage('updating album cover...');
    try {
      await onUpdateCoverUrl(selectedAlbum.id, normalized);
      setCoverUrlInput('');
      showNotice('album cover updated.');
    } catch (err) {
      showError(err, 'Could not update album cover.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePhotosUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    event.target.value = '';
    if (!fileList || fileList.length === 0 || !selectedAlbum) return;

    const validFiles: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!isValidImageFile(file)) continue;
      if (!validateOriginalFileSize(file.size).valid) continue;
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      setActionError('Please select valid image files (JPEG, PNG, WebP, or HEIC).');
      return;
    }

    setBusyMessage(`adding ${validFiles.length} photo(s)...`);
    try {
      const result = await onUploadPhotos(
        selectedAlbum,
        uploadCategory,
        validFiles,
        autoSort && hasBothRangeAlbums,
        (msg) => setBusyMessage(msg)
      );
      if (result.dayOne > 0 || result.zeroth > 0) {
        showNotice(
          `added ${result.count} photo(s) (${result.dayOne} → day one, ${result.zeroth} → zeroth).`
        );
      } else {
        showNotice(`added ${result.count} photo(s) to ${selectedAlbum.name}.`);
      }
    } catch (err) {
      showError(err, 'One or more photos could not be uploaded.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleAddUrlsSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedAlbum) return;
    const { validUrls, invalidCount } = parseBulkImageUrls(urlInput);
    if (validUrls.length === 0) {
      setActionError(
        'Paste at least one valid image URL (e.g. https://..., GitHub link, Google Drive link, or IMG_1352.jpg).'
      );
      return;
    }

    setBusyMessage(`adding ${validUrls.length} photo URL(s)...`);
    try {
      const result = await onAddPhotoUrls(
        selectedAlbum,
        uploadCategory,
        validUrls,
        autoSort && hasBothRangeAlbums
      );
      setUrlInput('');
      const skippedText = invalidCount > 0 ? ` (${invalidCount} invalid skipped)` : '';
      if (result.dayOne > 0 || result.zeroth > 0) {
        showNotice(
          `added ${result.count} photo(s)${skippedText} (${result.dayOne} → day one, ${result.zeroth} → zeroth).`
        );
      } else {
        showNotice(`added ${result.count} photo(s) to ${selectedAlbum.name}${skippedText}.`);
      }
    } catch (err) {
      showError(err, 'Could not add photo URLs.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleMigrate = async () => {
    setBusyMessage('syncing local albums to firebase...');
    try {
      const summary = await onMigrateLocalArchive((msg) => setBusyMessage(msg));
      showNotice(summary);
    } catch (err) {
      showError(err, 'Sync failed. Make sure Firebase rules are deployed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);

    setBusyMessage(target.type === 'album' ? 'deleting album...' : 'deleting photo...');
    try {
      if (target.type === 'album') {
        const remaining = albums.filter((a) => a.id !== target.album.id);
        await onDeleteAlbum(target.album);
        setSelectedAlbumId(remaining[0]?.id ?? '');
        showNotice(`deleted album "${target.album.name}".`);
      } else {
        await onDeletePhoto(target.albumId, target.photo);
        showNotice('photo deleted.');
      }
    } catch (err) {
      showError(err, 'Delete operation failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const isBusy = busyMessage !== null;
  const selectedPhotos = selectedAlbum ? selectedAlbum.photos : [];
  const selectedCounts = selectedAlbum ? getAlbumPhotoCounts(selectedAlbum) : null;
  const musicPreview = parseMusicEmbed(draftSettings.musicUrl);

  return (
    <main className="min-h-screen w-full px-4 sm:px-8 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto bunny-shell p-2.5 sm:p-3">
        <div className="bunny-inner p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b-2 border-[#d9c7f2]">
            <div>
              <button
                type="button"
                onClick={onBackHome}
                className="bunny-pill-plain px-3.5 py-1 text-xs font-semibold"
              >
                ← back to site
              </button>
              <div className="mt-3 flex items-center gap-2.5">
                <TulipDuo className="w-9 h-8 shrink-0" />
                <h1 className="font-display text-3xl font-semibold text-[#b45ec9]">manage museum</h1>
              </div>
              <p className="mt-1 text-xs font-semibold text-[#7b65aa] break-all">
                {adminEmail} · {dataMode === 'cloud' ? 'cloud connected' : 'saving in this browser'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasLocalArchiveToMigrate && dataMode === 'cloud' && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleMigrate()}
                  className="bunny-pill-solid inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>sync to cloud</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="bunny-pill-plain inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>sign out</span>
              </button>
            </div>
          </div>

          {/* Simple 2-tab bar */}
          <div role="tablist" aria-label="Manage sections" className="flex flex-wrap items-center gap-2.5 mt-5">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'albums'}
              onClick={() => setActiveTab('albums')}
              className={`bunny-tab px-5 py-1.5 text-sm font-semibold whitespace-nowrap ${
                activeTab === 'albums' ? 'bunny-pill-solid' : 'bunny-pill-plain text-[#6a569e]'
              }`}
            >
              albums &amp; photos ({albums.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'settings'}
              onClick={() => setActiveTab('settings')}
              className={`bunny-tab px-5 py-1.5 text-sm font-semibold whitespace-nowrap ${
                activeTab === 'settings' ? 'bunny-pill-solid' : 'bunny-pill-plain text-[#6a569e]'
              }`}
            >
              title &amp; vinyl music
            </button>
          </div>

          {cloudNotice && (
            <p role="status" className="mt-5 text-xs font-semibold text-[#5c498c] bg-[#fffaf5] border-2 border-[#cbb5f8] rounded-xl px-4 py-3 leading-relaxed">
              {cloudNotice}
            </p>
          )}

          {busyMessage && (
            <p role="status" className="mt-5 text-xs font-bold text-[#5c498c] bg-[#ede4fc] border-2 border-[#7d6dc4] rounded-xl px-4 py-2.5">
              {busyMessage}
            </p>
          )}

          {actionError && (
            <p role="alert" className="mt-5 text-xs font-bold text-[#9b2c68] bg-[#ffeef5] border-2 border-[#e08bb6] rounded-xl px-4 py-2.5">
              {actionError}
            </p>
          )}

          {feedback && (
            <p role="status" className="mt-5 text-xs font-bold text-[#4a6f6b] bg-[#ecfaf6] border-2 border-[#8ec9bd] rounded-xl px-4 py-2.5 flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{feedback}</span>
            </p>
          )}

          {/* TAB 1: ALBUMS & PHOTOS */}
          {activeTab === 'albums' && (
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-7 items-start">
              <aside className="space-y-4">
                <div className="bg-white/75 border-2 border-[#cbb5f8] rounded-2xl p-3">
                  <p className="text-xs font-bold text-[#7b65aa] px-2 pb-2 border-b-2 border-dashed border-[#dfd0fc]">
                    your albums
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {albums.map((album) => {
                      const counts = getAlbumPhotoCounts(album);
                      const active = selectedAlbum?.id === album.id;
                      const rangeHint =
                        album.id === DAY_ONE_ALBUM_ID
                          ? '1352–1377'
                          : album.id === ZEROTH_ALBUM_ID
                            ? '1401–1504'
                            : null;
                      return (
                        <li key={album.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedAlbumId(album.id)}
                            className={`w-full p-2 text-left flex items-center gap-3 rounded-xl border-2 transition-colors ${
                              active
                                ? 'bg-[#efe2fb] border-[#9685d1]'
                                : 'bg-transparent border-transparent hover:bg-[#f5ecfc]'
                            }`}
                          >
                            <div className="w-12 h-12 rounded-xl border-2 border-[#7d6dc4] overflow-hidden shrink-0">
                              <ArchiveImage
                                src={album.coverUrl}
                                alt={album.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-bold truncate ${active ? 'text-[#b45ec9]' : 'text-[#5c498c]'}`}>
                                {album.name}
                              </p>
                              <p className="text-[11px] font-semibold text-[#8470ad] tabular-nums">
                                {counts.total} {counts.total === 1 ? 'photo' : 'photos'}
                                {rangeHint ? ` · ${rangeHint}` : ''}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <form
                  onSubmit={(e) => void handleCreateAlbumSubmit(e)}
                  noValidate
                  className="bg-white/75 border-2 border-[#cbb5f8] rounded-2xl p-3.5"
                >
                  <label htmlFor="new-album-name" className="block text-xs font-bold text-[#b45ec9] mb-1.5">
                    add another album
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="new-album-name"
                      type="text"
                      value={newAlbumName}
                      onChange={(e) => {
                        setNewAlbumName(e.target.value);
                        if (newAlbumError) setNewAlbumError(null);
                      }}
                      placeholder="album name"
                      className="bunny-input min-w-0 flex-1 px-3 py-1.5 text-sm font-semibold"
                    />
                    <button
                      type="submit"
                      disabled={isBusy}
                      aria-label="Create album"
                      className="bunny-pill-solid px-3 py-1.5 disabled:opacity-60 shrink-0"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  {newAlbumError && (
                    <p role="alert" className="mt-1 text-xs font-bold text-[#9b2c68]">
                      {newAlbumError}
                    </p>
                  )}
                </form>
              </aside>

              <section aria-label="Album editor" className="min-w-0 space-y-6">
                {!selectedAlbum ? (
                  <div className="bg-white/70 border-2 border-[#cbb5f8] rounded-2xl p-10 text-center">
                    <SittingBunny className="w-14 h-14 mx-auto mb-2" />
                    <p className="font-display text-lg text-[#b45ec9]">pick or create an album</p>
                  </div>
                ) : (
                  <>
                    {/* Easy Upload Box: Phone OR Whole URLs */}
                    <div className="p-5 bg-white/80 border-2 border-[#cbb5f8] rounded-2xl space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-display text-xl font-semibold text-[#b45ec9]">
                            add photos to &ldquo;{selectedAlbum.name}&rdquo;
                          </h2>
                          <p className="text-xs font-semibold text-[#7b65aa] mt-0.5">
                            upload straight from your phone, or paste whole image URLs below.
                          </p>
                        </div>

                        <div role="group" aria-label="Camera tag" className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setUploadCategory('PHONE')}
                            className={`bunny-tab px-3 py-1 text-xs font-semibold ${
                              uploadCategory === 'PHONE' ? 'bunny-pill-solid' : 'bunny-pill-plain'
                            }`}
                          >
                            phone
                          </button>
                          <button
                            type="button"
                            onClick={() => setUploadCategory('DIGICAM')}
                            className={`bunny-tab px-3 py-1 text-xs font-semibold ${
                              uploadCategory === 'DIGICAM' ? 'bunny-pill-solid' : 'bunny-pill-plain'
                            }`}
                          >
                            digicam
                          </button>
                        </div>
                      </div>

                      {hasBothRangeAlbums && (
                        <label className="flex items-start gap-2.5 text-xs font-semibold text-[#5c498c] bg-[#f7eefc] border-2 border-[#d9c7f2] rounded-xl px-3.5 py-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoSort}
                            onChange={(e) => setAutoSort(e.target.checked)}
                            className="mt-0.5 accent-[#b45ec9]"
                          />
                          <span>
                            auto-sort by photo number: <strong>1352–1377 → day one</strong> and{' '}
                            <strong>1401–1504 → zeroth</strong>
                          </span>
                        </label>
                      )}

                      {/* Option 1: Upload from Phone */}
                      <div>
                        <input
                          ref={photosInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => void handlePhotosUpload(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => photosInputRef.current?.click()}
                          className="w-full py-6 px-5 border-2 border-dashed border-[#9685d1] rounded-2xl bg-[#fbf6ff] hover:bg-[#f2e7fd] flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-60"
                        >
                          <div className="flex items-center gap-2 text-[#b45ec9]">
                            <Smartphone className="w-5 h-5" aria-hidden="true" />
                            <Upload className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <span className="font-display text-base font-semibold text-[#5c498c]">
                            {isBusy ? busyMessage : 'upload photos from phone'}
                          </span>
                          <span className="text-xs font-semibold text-[#8470ad]">
                            select one or many photos at once
                          </span>
                        </button>
                      </div>

                      {/* Option 2: Paste Whole Photo URLs */}
                      <form onSubmit={(e) => void handleAddUrlsSubmit(e)} className="pt-4 border-t-2 border-dashed border-[#dfd0fc] space-y-2.5">
                        <label htmlFor="bulk-photo-urls" className="flex items-center gap-1.5 text-sm font-bold text-[#5c498c]">
                          <Link2 className="w-4 h-4 text-[#b45ec9]" aria-hidden="true" />
                          <span>or paste photo URLs (one per line)</span>
                        </label>
                        <textarea
                          id="bulk-photo-urls"
                          rows={4}
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder={'https://raw.githubusercontent.com/.../1352.jpg\nhttps://github.com/.../blob/main/1353.jpg\n1354.jpg'}
                          className="bunny-input w-full px-3.5 py-2.5 text-xs font-semibold leading-relaxed"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-[#8470ad]">
                            accepts direct URLs, GitHub links, Google Drive links, Dropbox links, or filenames — always shown as pure photos.
                          </p>
                          <button
                            type="submit"
                            disabled={isBusy || !urlInput.trim()}
                            className="bunny-pill-solid px-5 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                          >
                            add URLs as photos
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Album Cover & Name */}
                    <div className="grid grid-cols-1 md:grid-cols-[164px_1fr] gap-5 p-5 bg-white/75 border-2 border-[#cbb5f8] rounded-2xl">
                      <div>
                        <div className="bunny-photo-well aspect-square overflow-hidden">
                          <ArchiveImage
                            src={selectedAlbum.coverUrl}
                            alt={`${selectedAlbum.name} cover`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <input
                          ref={coverInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleCoverUpload(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => coverInputRef.current?.click()}
                          className="mt-2.5 w-full py-1.5 px-3 text-xs font-semibold bunny-pill-plain inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>change cover</span>
                        </button>
                      </div>

                      <div className="flex flex-col justify-between gap-4">
                        <form onSubmit={(e) => void handleRenameSubmit(e)} noValidate>
                          <label htmlFor="edit-album-name" className="block text-xs font-bold text-[#b45ec9] mb-1">
                            album name
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              id="edit-album-name"
                              type="text"
                              value={editingName}
                              onChange={(e) => {
                                setEditingName(e.target.value);
                                if (renameError) setRenameError(null);
                                if (renameSaved) setRenameSaved(false);
                              }}
                              className="bunny-input flex-1 px-3 py-1.5 text-sm font-semibold"
                            />
                            <button
                              type="submit"
                              disabled={isBusy}
                              className="bunny-pill-solid px-4 py-1.5 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                            >
                              {renameSaved ? 'saved' : 'save name'}
                            </button>
                          </div>
                          {renameError && (
                            <p role="alert" className="mt-1 text-xs font-bold text-[#9b2c68]">
                              {renameError}
                            </p>
                          )}
                        </form>

                        <form onSubmit={(e) => void handleCoverUrlSubmit(e)} className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={coverUrlInput}
                            onChange={(e) => setCoverUrlInput(e.target.value)}
                            placeholder="or paste cover photo URL..."
                            className="bunny-input flex-1 px-3 py-1.5 text-xs font-semibold"
                          />
                          <button
                            type="submit"
                            disabled={isBusy || !coverUrlInput.trim()}
                            className="bunny-pill-plain px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                          >
                            use cover URL
                          </button>
                        </form>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onViewAlbumPublic(selectedAlbum.id)}
                            className="bunny-pill-plain px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>open album</span>
                          </button>

                          {albums.length > 1 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPendingDelete({ type: 'album', album: selectedAlbum })}
                              className="px-3 py-1.5 text-xs font-bold rounded-xl border-2 border-[#e08bb6] text-[#9b2c68] bg-[#ffeef5] hover:bg-[#ffe0ee] disabled:opacity-60 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>delete album</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Photos grid inside album */}
                    <div>
                      <div className="flex items-center justify-between gap-4 mb-4">
                        <h3 className="font-display text-lg font-semibold text-[#b45ec9]">
                          photos in {selectedAlbum.name}
                        </h3>
                        <p className="text-xs font-bold text-[#7b65aa] tabular-nums">
                          {selectedCounts?.total ?? 0} total
                        </p>
                      </div>

                      {selectedPhotos.length === 0 ? (
                        <p className="py-10 text-center text-sm font-semibold text-[#7b65aa] bg-white/70 border-2 border-[#cbb5f8] rounded-2xl">
                          no photos here yet — upload from your phone or paste URLs above.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                          {selectedPhotos.map((photo) => {
                            const isCover = selectedAlbum.coverUrl === photo.originalUrl;
                            return (
                              <article key={photo.id} className="bunny-photo-shell !p-1.5">
                                <div className="bunny-photo-well aspect-square overflow-hidden">
                                  <ArchiveImage
                                    src={photo.thumbnailUrl}
                                    alt={photo.title}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="pt-2 px-1 flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isCover || isBusy}
                                    onClick={() => {
                                      void onSetCoverFromPhoto(selectedAlbum.id, photo)
                                        .then(() => showNotice('album cover updated.'))
                                        .catch((err) => showError(err, 'Could not update cover.'));
                                    }}
                                    className="text-[11px] font-bold text-[#6c54a3] hover:text-[#b45ec9] disabled:text-[#a898c9] truncate"
                                  >
                                    {isCover ? 'cover' : 'set cover'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setPendingDelete({
                                        type: 'photo',
                                        albumId: selectedAlbum.id,
                                        photo,
                                      })
                                    }
                                    aria-label={`Delete ${photo.title}`}
                                    className="text-[11px] font-bold text-[#b83276] hover:underline disabled:opacity-50"
                                  >
                                    delete
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: TITLE & VINYL MUSIC */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveText} className="mt-7 space-y-5 max-w-xl">
              <div>
                <label htmlFor="home-title" className="block text-sm font-bold text-[#5c498c] mb-1">
                  museum title
                </label>
                <input
                  id="home-title"
                  type="text"
                  value={draftSettings.homeTitle}
                  onChange={(e) => setDraftSettings({ ...draftSettings, homeTitle: e.target.value })}
                  className="bunny-input w-full px-3.5 py-2 text-sm font-semibold"
                />
              </div>

              <div className="pt-3 border-t-2 border-dashed border-[#d9c7f2] space-y-4">
                <div>
                  <label htmlFor="music-label" className="block text-sm font-bold text-[#5c498c] mb-1">
                    vinyl player text
                  </label>
                  <input
                    id="music-label"
                    type="text"
                    value={draftSettings.musicLabel}
                    onChange={(e) => setDraftSettings({ ...draftSettings, musicLabel: e.target.value })}
                    className="bunny-input w-full px-3.5 py-2 text-sm font-semibold"
                  />
                </div>

                <div>
                  <label htmlFor="music-url" className="block text-sm font-bold text-[#5c498c] mb-1">
                    Spotify playlist / album link
                  </label>
                  <input
                    id="music-url"
                    type="url"
                    value={draftSettings.musicUrl}
                    onChange={(e) => setDraftSettings({ ...draftSettings, musicUrl: e.target.value })}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="bunny-input w-full px-3.5 py-2 text-sm font-semibold"
                  />
                  {draftSettings.musicUrl && musicPreview.kind === 'none' && (
                    <p className="mt-1 text-xs font-bold text-[#9b2c68]">
                      couldn&apos;t recognize that link — try a Spotify, YouTube, SoundCloud, or .mp3 URL.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#5c498c] mb-1.5">
                    vinyl center label photo
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-14 h-14 rounded-full border-2 border-[#7d6dc4] overflow-hidden shrink-0">
                      <ArchiveImage
                        src={draftSettings.vinylCoverUrl || '/cover_sunday_mornings_1797699900420.jpg'}
                        alt="Vinyl label preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <input
                      ref={vinylCoverInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleVinylCoverFile(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => vinylCoverInputRef.current?.click()}
                      className="bunny-pill-plain px-3.5 py-1.5 text-xs font-semibold"
                    >
                      upload from phone
                    </button>
                    <input
                      type="text"
                      value={draftSettings.vinylCoverUrl || ''}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          vinylCoverUrl: normalizeImageUrl(e.target.value) || e.target.value,
                        })
                      }
                      placeholder="or paste image URL"
                      className="bunny-input flex-1 min-w-[180px] px-3 py-1.5 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="submit" className="bunny-pill-solid px-5 py-2 text-sm font-semibold">
                  save changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftSettings(DEFAULT_SITE_SETTINGS);
                    onSaveSiteSettings(DEFAULT_SITE_SETTINGS);
                    showNotice('reset to defaults.');
                  }}
                  className="bunny-pill-plain px-4 py-2 text-sm font-semibold"
                >
                  reset defaults
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title={pendingDelete.type === 'album' ? 'delete album?' : 'delete photo?'}
          description={
            pendingDelete.type === 'album'
              ? `delete "${pendingDelete.album.name}" and its photos?`
              : 'remove this photo from the album?'
          }
          confirmLabel="delete"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </main>
  );
}
