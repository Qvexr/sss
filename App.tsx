import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Camera, MessageCircle, Sliders, X } from 'lucide-react';
import { fetchPublicAlbum, fetchPublicArchive, fetchPublicStudio } from './api.ts';
import Admin from './Admin.tsx';
import Diary from './Diary.tsx';
import Messenger from './Messenger.tsx';
import PhotoStudio from './PhotoStudio.tsx';
import SiteOverlays from './SiteOverlays.tsx';
import type {
  AlbumDetail,
  AlbumSummary,
  Photo,
  PhotoCategory,
  StudioConfig,
  StudioScope,
} from './types.ts';
import { isSafeHttpUrl } from './urls.ts';

type Route =
  | { view: 'home' }
  | { view: 'gallery' }
  | { view: 'album'; slug: string }
  | { view: 'studio' }
  | { view: 'diary' }
  | { view: 'messages' }
  | { view: 'admin' };

function parseRoute(pathname: string): Route {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { view: 'admin' };
  if (clean === '/gallery') return { view: 'gallery' };
  if (clean === '/studio') return { view: 'studio' };
  if (clean === '/diary') return { view: 'diary' };
  if (clean === '/messages') return { view: 'messages' };
  const match = clean.match(/^\/album\/([^/]+)$/);
  if (match) {
    try {
      return { view: 'album', slug: decodeURIComponent(match[1]) };
    } catch {
      return { view: 'album', slug: match[1] };
    }
  }
  return { view: 'home' };
}

function SafeImage({
  src,
  alt,
  className,
  placeholderLabel,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className: string;
  placeholderLabel: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState(false);
  const safe = isSafeHttpUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || !safe || failed) {
    return (
      <div
        className="flex min-h-[140px] w-full flex-col items-center justify-center border border-[#023e8a]/50 bg-[#ade8f4]/30 p-4 text-center text-xs text-[#023e8a]/80"
        role="img"
        aria-label={alt}
      >
        <span>[{!src ? 'no image url' : !safe ? 'invalid url' : 'image failed to load'}]</span>
        <span className="mt-1 break-all text-[11px] text-[#023e8a]/65">{placeholderLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function SpotifyPlayerBar({ embedUrl }: { embedUrl: string | null }) {
  if (!embedUrl || !isSafeHttpUrl(embedUrl)) return null;
  return (
    <div
      className="fixed right-0 bottom-0 left-0 z-40 border-t-2 border-[#023e8a] bg-[#ade8f4] px-2 py-1.5"
      aria-label="Spotify playlist player"
    >
      <div className="mx-auto max-w-5xl">
        <iframe
          title="Sugumwah Spotify Playlist"
          src={embedUrl}
          width="100%"
          height="80"
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="block w-full bg-[#023e8a]"
        />
      </div>
    </div>
  );
}

function Lightbox({
  photos,
  index,
  onClose,
  onPrev,
  onNext,
}: {
  photos: Photo[];
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const touchStartX = useRef<number | null>(null);
  const current = photos[index];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') onPrev();
      else if (e.key === 'ArrowRight') onNext();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, onPrev, onNext]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#023e8a]/95 text-[#f2fbfe]"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) >= 45) {
          if (delta > 0) onPrev();
          else onNext();
        }
      }}
    >
      <div className="flex items-center justify-between border-b border-[#ade8f4]/40 px-3 py-2 text-xs">
        <div className="flex items-center gap-3">
          <span>{current.category}</span>
          <span>
            {index + 1} / {photos.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border border-[#ade8f4] px-2.5 py-1 text-xs hover:bg-[#ade8f4] hover:text-[#023e8a]"
        >
          close [esc]
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6">
        <div className="flex max-h-full max-w-full flex-col items-center justify-center">
          <SafeImage
            src={current.imageUrl}
            alt={current.caption || `${current.category} photo ${index + 1}`}
            placeholderLabel="check image url in admin"
            loading="eager"
            className="max-h-[75vh] max-w-full object-contain"
          />
          {current.caption && (
            <p className="mt-2 max-w-xl text-center text-xs text-[#ade8f4]">{current.caption}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#ade8f4]/40 px-3 py-2 text-xs">
        <button
          type="button"
          onClick={onPrev}
          disabled={photos.length <= 1}
          className="border border-[#ade8f4] px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#ade8f4] hover:text-[#023e8a]"
        >
          &larr; prev
        </button>
        <span className="text-[11px] text-[#ade8f4]/80">arrow keys or swipe</span>
        <button
          type="button"
          onClick={onNext}
          disabled={photos.length <= 1}
          className="border border-[#ade8f4] px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#ade8f4] hover:text-[#023e8a]"
        >
          next &rarr;
        </button>
      </div>
    </div>
  );
}

function PetCorner({
  name,
  src,
  side,
  bottomOffsetClass,
  onClick,
}: {
  name: 'Arlene' | 'Tiki';
  src: string;
  side: 'left' | 'right';
  bottomOffsetClass: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name}
      title={name}
      className={`pet-companion fixed z-30 flex flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-[#023e8a] ${
        side === 'left' ? 'left-3 sm:left-6' : 'right-3 sm:right-6'
      } ${bottomOffsetClass}`}
    >
      <img
        src={src}
        alt={name}
        className="pixelated h-16 w-16 object-contain drop-shadow-[0_2px_0_rgba(2,62,138,0.22)] sm:h-20 sm:w-20"
      />
      <span className="font-pixel text-base leading-none text-[#023e8a]">{name}</span>
    </button>
  );
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [spotifyEmbedUrl, setSpotifyEmbedUrl] = useState<string | null>(null);
  const [loadingArchive, setLoadingArchive] = useState(true);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [activeAlbum, setActiveAlbum] = useState<AlbumDetail | null>(null);
  const [loadingAlbum, setLoadingAlbum] = useState(false);
  const [albumError, setAlbumError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<PhotoCategory>('DIGICAM');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [studioPhotos, setStudioPhotos] = useState<Photo[]>([]);
  const [studioConfigs, setStudioConfigs] = useState<Record<StudioScope, StudioConfig> | null>(
    null
  );
  const [petPopup, setPetPopup] = useState<'Arlene' | 'Tiki' | null>(null);

  const route = useMemo(() => parseRoute(pathname), [pathname]);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    setLightboxIndex(null);
    setPetPopup(null);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setLightboxIndex(null);
      setPetPopup(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!petPopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPetPopup(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [petPopup]);

  const loadArchive = useCallback(async () => {
    setLoadingArchive(true);
    setArchiveError(null);
    try {
      const data = await fetchPublicArchive();
      setAlbums(data.albums);
      setSpotifyEmbedUrl(data.spotifyEmbedUrl);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Failed to load archive.');
    } finally {
      setLoadingArchive(false);
    }
  }, []);

  const loadStudio = useCallback(async () => {
    try {
      const data = await fetchPublicStudio();
      setStudioConfigs(data.configs);
    } catch {
      // Non-fatal: site remains usable even if studio migration isn't applied yet
    }
  }, []);

  useEffect(() => {
    void loadArchive();
    void loadStudio();
  }, [loadArchive, loadStudio]);

  useEffect(() => {
    if (route.view !== 'album') {
      setActiveAlbum(null);
      setAlbumError(null);
      return;
    }

    let cancelled = false;
    setLoadingAlbum(true);
    setAlbumError(null);
    setLightboxIndex(null);

    fetchPublicAlbum(route.slug)
      .then((detail) => {
        if (cancelled) return;
        setActiveAlbum(detail);
        const hasDigicam = detail.photos.some((p) => p.category === 'DIGICAM');
        const hasPhone = detail.photos.some((p) => p.category === 'PHONE');
        setSelectedCategory(hasDigicam || !hasPhone ? 'DIGICAM' : 'PHONE');
      })
      .catch((err) => {
        if (cancelled) return;
        setActiveAlbum(null);
        setAlbumError(err instanceof Error ? err.message : 'Album not found.');
      })
      .finally(() => {
        if (!cancelled) setLoadingAlbum(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  // Populate Photo Studio picker with photos from the active album or all published albums
  useEffect(() => {
    if (route.view !== 'studio') return;
    if (activeAlbum && activeAlbum.photos.length > 0) {
      setStudioPhotos(activeAlbum.photos);
      return;
    }
    if (albums.length === 0) {
      setStudioPhotos([]);
      return;
    }
    let cancelled = false;
    Promise.all(albums.map((a) => fetchPublicAlbum(a.slug).catch(() => null))).then((details) => {
      if (cancelled) return;
      const merged: Photo[] = [];
      for (const d of details) {
        if (d) merged.push(...d.photos);
      }
      setStudioPhotos(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [route.view, activeAlbum, albums]);

  const categoryPhotos = useMemo(() => {
    if (!activeAlbum) return [];
    return activeAlbum.photos.filter((p) => p.category === selectedCategory);
  }, [activeAlbum, selectedCategory]);

  const handlePrevPhoto = useCallback(() => {
    if (categoryPhotos.length === 0) return;
    setLightboxIndex((prev) =>
      prev === null ? null : (prev - 1 + categoryPhotos.length) % categoryPhotos.length
    );
  }, [categoryPhotos.length]);

  const handleNextPhoto = useCallback(() => {
    if (categoryPhotos.length === 0) return;
    setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % categoryPhotos.length));
  }, [categoryPhotos.length]);

  const bottomPad = spotifyEmbedUrl ? 'pb-28' : 'pb-14';
  const petBottomOffset = spotifyEmbedUrl ? 'bottom-24' : 'bottom-4';
  const isHome = route.view === 'home';
  const isAdmin = route.view === 'admin';
  const overlayScope: Exclude<StudioScope, 'global'> | null =
    route.view === 'home'
      ? 'home'
      : route.view === 'gallery' || route.view === 'album'
        ? 'gallery'
        : route.view === 'diary'
          ? 'diary'
          : route.view === 'messages'
            ? 'messages'
            : null;

  return (
    <div
      className={`min-h-screen text-[#023e8a] ${
        !isAdmin ? `sugumwah-site-root ${isHome ? 'sugumwah-desk' : 'bg-[#f2fbfe]'} ${bottomPad}` : 'bg-[#f2fbfe]'
      }`}
    >
      {isAdmin ? (
        <Admin
          hasSpotifyBar={Boolean(spotifyEmbedUrl)}
          onNavigateHome={() => {
            void loadArchive();
            void loadStudio();
            navigate('/');
          }}
          onOpenPublishedAlbum={(slug) => {
            void loadArchive();
            void loadStudio();
            navigate(`/album/${encodeURIComponent(slug)}`);
          }}
          onArchiveChanged={() => {
            void loadArchive();
          }}
          onStudioChanged={() => {
            void loadStudio();
          }}
        />
      ) : (
        <>
      {/* Clean 3-Zone Top Bar */}
      <header className="relative z-10 border-b-2 border-[#023e8a] bg-[#f2fbfe]/92 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 sm:gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight lowercase text-[#023e8a] hover:underline"
          >
            sugumwah
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-4 text-xs sm:gap-6"
          >
            <a
              href="/gallery"
              onClick={(e) => {
                e.preventDefault();
                navigate('/gallery');
              }}
              className={`shrink-0 whitespace-nowrap underline-offset-4 hover:underline ${
                route.view === 'gallery' || route.view === 'album' || route.view === 'studio'
                  ? 'font-semibold text-[#023e8a] underline'
                  : 'text-[#023e8a]/70'
              }`}
            >
              Gallery
            </a>
            <a
              href="/diary"
              onClick={(e) => {
                e.preventDefault();
                navigate('/diary');
              }}
              className={`shrink-0 whitespace-nowrap underline-offset-4 hover:underline ${
                route.view === 'diary'
                  ? 'font-semibold text-[#023e8a] underline'
                  : 'text-[#023e8a]/70'
              }`}
            >
              Diary
            </a>
            <a
              href="/messages"
              onClick={(e) => {
                e.preventDefault();
                navigate('/messages');
              }}
              className={`shrink-0 whitespace-nowrap underline-offset-4 hover:underline ${
                route.view === 'messages'
                  ? 'font-semibold text-[#023e8a] underline'
                  : 'text-[#023e8a]/70'
              }`}
            >
              Messaging
            </a>
          </nav>

          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin');
            }}
            className="shrink-0 whitespace-nowrap text-xs text-[#023e8a]/70 underline-offset-4 hover:text-[#023e8a] hover:underline"
          >
            admin
          </a>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-4 py-6 sm:py-10">
        {/* ==================== HOMEPAGE (Asymmetric Personal Zine Layout) ==================== */}
        {route.view === 'home' && (
          <section className="flex min-h-[62vh] flex-col items-center justify-center pb-16">
            <div className="w-full max-w-4xl">
              <h1
                className="max-w-2xl text-xl leading-relaxed font-bold text-[#023e8a] sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                &ldquo;A fraction of my multidimensional love fit into a 2d screen&rdquo;
              </h1>

              {/* Exactly THREE primary destinations */}
              <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-12">
                <a
                  href="/gallery"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/gallery');
                  }}
                  className="zine-card flex min-h-[220px] flex-col justify-between border-2 border-[#023e8a] bg-[#ffffff] p-5 text-left md:col-span-7"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Camera className="h-6 w-6 text-[#00b4d8]" strokeWidth={1.8} />
                      <h2 className="mt-4 text-xl font-bold text-[#023e8a]">
                        Gallery
                      </h2>
                      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#023e8a]/80">
                        Albums, digicam frames, phone snaps, and the photo studio.
                      </p>
                    </div>
                    <span className="shrink-0 border border-[#023e8a] bg-[#ade8f4] px-2 py-1 text-[11px] font-semibold text-[#023e8a] tabular-nums">
                      {loadingArchive
                        ? 'loading...'
                        : `${albums.length} ${albums.length === 1 ? 'album' : 'albums'}`}
                    </span>
                  </div>
                  {albums.length > 0 && (
                    <div className="mt-5 flex items-center gap-2">
                      {albums.slice(0, 4).map((album) => (
                        <div
                          key={album.id}
                          className="h-12 w-16 shrink-0 overflow-hidden border border-[#023e8a] bg-[#ade8f4]/30"
                        >
                          <SafeImage
                            src={album.coverUrl}
                            alt={album.title}
                            placeholderLabel={album.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </a>

                <div className="flex flex-col gap-5 md:col-span-5">
                  <a
                    href="/diary"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/diary');
                    }}
                    className="zine-card flex items-start justify-between gap-4 border-2 border-[#023e8a] bg-[#f3e8ca] p-5 text-left"
                  >
                    <div>
                      <BookOpen className="h-5 w-5 text-[#4a2d15]" strokeWidth={1.8} />
                      <h2 className="mt-3 text-lg font-bold text-[#2b190b]">
                        Diary
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#5c4023]">
                        Parchment pages in pixel ink.
                      </p>
                    </div>
                    <span className="shrink-0 font-pixel text-base text-[#5c4023]">
                      Book &amp; Quill
                    </span>
                  </a>

                  <a
                    href="/messages"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/messages');
                    }}
                    className="zine-card flex items-start justify-between gap-4 border-2 border-[#023e8a] bg-[#ade8f4] p-5 text-left"
                  >
                    <div>
                      <MessageCircle className="h-5 w-5 text-[#023e8a]" strokeWidth={1.8} />
                      <h2 className="mt-3 text-lg font-bold text-[#023e8a]">
                        Messaging
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#023e8a]/85">
                        A quiet room for sugupa and suguma.
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[#023e8a]">
                      private
                    </span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ==================== GALLERY ==================== */}
        {route.view === 'gallery' && (
          <section>
            <div className="mb-6 flex flex-col gap-3 border-b-2 border-[#023e8a] pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1
                  className="text-lg leading-snug font-bold text-[#023e8a] sm:text-2xl"
                  style={{ textWrap: 'balance' }}
                >
                  &ldquo;photos stuck in the moments when time felt too fast&rdquo;
                </h1>
                <p className="mt-1.5 text-xs text-[#023e8a]/75 tabular-nums">
                  {albums.length} published {albums.length === 1 ? 'album' : 'albums'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/studio')}
                className="zine-card inline-flex shrink-0 items-center gap-2 border-2 border-[#023e8a] bg-[#ffffff] px-4 py-2 text-xs font-semibold text-[#023e8a]"
              >
                <Sliders className="h-3.5 w-3.5" />
                Photo Studio
              </button>
            </div>

            {loadingArchive && <p className="text-xs text-[#023e8a]/75">loading archive...</p>}
            {archiveError && (
              <div className="border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
                {archiveError}
              </div>
            )}
            {!loadingArchive && !archiveError && albums.length === 0 && (
              <div className="border-2 border-[#023e8a] bg-[#fff] p-6 text-xs">
                <p className="font-bold">no published albums yet.</p>
                <p className="mt-2 text-[#023e8a]/80">
                  open{' '}
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/admin');
                    }}
                    className="underline"
                  >
                    /admin
                  </a>{' '}
                  to create albums, add image URLs, and configure Spotify.
                </p>
              </div>
            )}
            {!loadingArchive && !archiveError && albums.length > 0 && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
                {albums.map((album) => (
                  <a
                    key={album.id}
                    href={`/album/${encodeURIComponent(album.slug)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/album/${encodeURIComponent(album.slug)}`);
                    }}
                    className="group block border-2 border-[#023e8a] bg-[#fff] p-2 hover:bg-[#d8f5fc]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden border border-[#023e8a]/40 bg-[#ade8f4]/30">
                      <SafeImage
                        src={album.coverUrl}
                        alt={album.title}
                        placeholderLabel={album.title}
                        className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
                      />
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-bold">{album.title}</span>
                      <span className="shrink-0 text-[#023e8a]/75 tabular-nums">{album.photoCount}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== ALBUM DETAIL ==================== */}
        {route.view === 'album' && (
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <a
                href="/gallery"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/gallery');
                }}
                className="inline-block border-2 border-[#023e8a] bg-[#fff] px-2.5 py-1 text-xs text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
              >
                &larr; back to gallery
              </a>
              <button
                type="button"
                onClick={() => navigate('/studio')}
                className="inline-flex items-center gap-1.5 border-2 border-[#023e8a] bg-[#fff] px-3 py-1 text-xs text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
              >
                <Sliders className="h-3.5 w-3.5" />
                Open Photo Studio
              </button>
            </div>

            {loadingAlbum && <p className="text-xs text-[#023e8a]/75">loading album...</p>}
            {albumError && (
              <div className="border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
                {albumError}
              </div>
            )}

            {!loadingAlbum && !albumError && activeAlbum && (
              <>
                <div className="mb-4 border-b-2 border-[#023e8a] pb-3">
                  <h1 className="text-base font-bold text-[#023e8a]">{activeAlbum.title}</h1>
                  <div className="mt-3 flex gap-2">
                    {(['DIGICAM', 'PHONE'] as PhotoCategory[]).map((cat) => {
                      const count =
                        cat === 'DIGICAM' ? activeAlbum.digicamCount : activeAlbum.phoneCount;
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat);
                            setLightboxIndex(null);
                          }}
                          className={`border-2 border-[#023e8a] px-3 py-1 text-xs tabular-nums ${
                            active
                              ? 'bg-[#023e8a] text-[#f2fbfe]'
                              : 'bg-[#fff] text-[#023e8a] hover:bg-[#ade8f4]'
                          }`}
                        >
                          {cat} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {categoryPhotos.length === 0 ? (
                  <div className="border-2 border-[#023e8a]/50 bg-[#fff] p-4 text-xs text-[#023e8a]/75">
                    no photos in {selectedCategory} yet.
                  </div>
                ) : (
                  <div className="columns-1 gap-4 sm:columns-2 md:columns-3">
                    {categoryPhotos.map((photo, idx) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="mb-4 block w-full break-inside-avoid border-2 border-[#023e8a] bg-[#fff] p-1 text-left hover:opacity-90"
                        aria-label={`Open ${photo.category} photo ${idx + 1}`}
                      >
                        <SafeImage
                          src={photo.imageUrl}
                          alt={photo.caption || `${activeAlbum.title} ${photo.category} ${idx + 1}`}
                          placeholderLabel="broken image url"
                          className="block h-auto w-full"
                        />
                        {photo.caption && (
                          <span className="block px-1 pt-1 text-[11px] text-[#023e8a]/80">
                            {photo.caption}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* ==================== PHOTO STUDIO ==================== */}
        {route.view === 'studio' && (
          <PhotoStudio
            galleryPhotos={studioPhotos}
            onBack={() => navigate('/gallery')}
          />
        )}

        {/* ==================== DIARY ==================== */}
        {route.view === 'diary' && <Diary />}

        {/* ==================== MESSAGING ==================== */}
        {route.view === 'messages' && <Messenger />}
      </main>

      {/* Published Website Studio overlays (isolated from /admin and /studio tool) */}
      {overlayScope && <SiteOverlays scope={overlayScope} configs={studioConfigs} />}

      {/* ==================== ARLENE & TIKI (Homepage corners) ==================== */}
      {isHome && (
        <>
          <PetCorner
            name="Arlene"
            src="/assets/aistudio/pixel_cat_32945147.png"
            side="left"
            bottomOffsetClass={petBottomOffset}
            onClick={() => setPetPopup('Arlene')}
          />
          <PetCorner
            name="Tiki"
            src="/assets/aistudio/pixel_dog_5996eda2.png"
            side="right"
            bottomOffsetClass={petBottomOffset}
            onClick={() => setPetPopup('Tiki')}
          />
        </>
      )}

      {/* Exact popup message when Arlene or Tiki is clicked */}
      {petPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={petPopup}
          onClick={() => setPetPopup(null)}
        >
          <div
            className="pet-popup relative flex w-full max-w-sm flex-col items-center border-2 border-[#023e8a] bg-[#f2fbfe] p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPetPopup(null)}
              aria-label="Close popup"
              className="absolute top-2.5 right-2.5 p-1 text-[#023e8a]/70 hover:text-[#023e8a]"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={
                petPopup === 'Arlene'
                  ? '/assets/aistudio/pixel_cat_32945147.png'
                  : '/assets/aistudio/pixel_dog_5996eda2.png'
              }
              alt={petPopup}
              className="pixelated h-24 w-24 object-contain"
            />
            <p className="mt-3 text-[11px] text-[#023e8a]/75">
              {petPopup === 'Arlene' ? "Arlene, sugupa's cat" : "Tiki, suguma's dog"}
            </p>
            <p className="font-pixel mt-2 text-2xl leading-snug text-[#023e8a] sm:text-3xl">
              {petPopup === 'Arlene'
                ? 'Im dead but yk whats immortal? The never ending love they emit'
                : 'Ab momos kiske liye bnege?'}
            </p>
          </div>
        </div>
      )}

      {lightboxIndex !== null && categoryPhotos.length > 0 && (
        <Lightbox
          photos={categoryPhotos}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onPrev={handlePrevPhoto}
          onNext={handleNextPhoto}
        />
      )}
        </>
      )}

      {/* Persistent Spotify Music Player (stays mounted across ALL routes including /admin) */}
      <SpotifyPlayerBar key="persistent-spotify-bar" embedUrl={spotifyEmbedUrl} />
    </div>
  );
}
