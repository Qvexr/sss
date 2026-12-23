import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPublicAlbum, fetchPublicArchive } from './api.ts';
import Admin from './Admin.tsx';
import type { AlbumDetail, AlbumSummary, Photo, PhotoCategory } from './types.ts';
import { isSafeHttpUrl } from './urls.ts';

function parseRoute(pathname: string):
  | { view: 'home' }
  | { view: 'album'; slug: string }
  | { view: 'admin' } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { view: 'admin' };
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
        className="flex min-h-[140px] w-full flex-col items-center justify-center border border-[#999] bg-[#e9e7e0] p-4 text-center text-xs text-[#444]"
        role="img"
        aria-label={alt}
      >
        <span>[{!src ? 'no image url' : !safe ? 'invalid url' : 'image failed to load'}]</span>
        <span className="mt-1 break-all text-[11px] text-[#666]">{placeholderLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function SpotifyPlayerBar({ embedUrl }: { embedUrl: string | null }) {
  if (!embedUrl || !isSafeHttpUrl(embedUrl)) return null;
  return (
    <div
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#111] bg-[#f4f3ef] px-2 py-1.5"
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
          className="block w-full bg-[#111]"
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
      className="fixed inset-0 z-50 flex flex-col bg-[#111]/95 text-[#f4f3ef]"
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
      <div className="flex items-center justify-between border-b border-[#444] px-3 py-2 text-xs">
        <div className="flex items-center gap-3">
          <span>{current.category}</span>
          <span>
            {index + 1} / {photos.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border border-[#f4f3ef] px-2.5 py-1 text-xs hover:bg-[#f4f3ef] hover:text-[#111]"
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
            <p className="mt-2 max-w-xl text-center text-xs text-[#ddd]">{current.caption}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#444] px-3 py-2 text-xs">
        <button
          type="button"
          onClick={onPrev}
          disabled={photos.length <= 1}
          className="border border-[#f4f3ef] px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#f4f3ef] hover:text-[#111]"
        >
          &larr; prev
        </button>
        <span className="text-[11px] text-[#bbb]">arrow keys or swipe</span>
        <button
          type="button"
          onClick={onNext}
          disabled={photos.length <= 1}
          className="border border-[#f4f3ef] px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#f4f3ef] hover:text-[#111]"
        >
          next &rarr;
        </button>
      </div>
    </div>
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

  const route = useMemo(() => parseRoute(pathname), [pathname]);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    setLightboxIndex(null);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setLightboxIndex(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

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

  if (route.view === 'admin') {
    return (
      <Admin
        onNavigateHome={() => {
          void loadArchive();
          navigate('/');
        }}
        onOpenPublishedAlbum={(slug) => {
          void loadArchive();
          navigate(`/album/${encodeURIComponent(slug)}`);
        }}
        onArchiveChanged={() => {
          void loadArchive();
        }}
      />
    );
  }

  const bottomPad = spotifyEmbedUrl ? 'pb-28' : 'pb-12';

  return (
    <div className={`min-h-screen bg-[#f4f3ef] text-[#111] ${bottomPad}`}>
      <header className="border-b border-[#111] px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-baseline justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="text-lg font-bold tracking-tight lowercase hover:underline"
          >
            sugumwah
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin');
            }}
            className="text-xs text-[#555] underline-offset-2 hover:text-[#111] hover:underline"
          >
            admin
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {route.view === 'home' && (
          <section>
            {loadingArchive && <p className="text-xs text-[#555]">loading archive...</p>}
            {archiveError && (
              <div className="border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
                {archiveError}
              </div>
            )}
            {!loadingArchive && !archiveError && albums.length === 0 && (
              <div className="border border-[#111] bg-[#fff] p-6 text-xs">
                <p className="font-bold">no published albums yet.</p>
                <p className="mt-2 text-[#555]">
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
                    className="group block border border-[#111] bg-[#fff] p-2 hover:bg-[#eceae3]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden border border-[#ccc] bg-[#e9e7e0]">
                      <SafeImage
                        src={album.coverUrl}
                        alt={album.title}
                        placeholderLabel={album.title}
                        className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
                      />
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-bold">{album.title}</span>
                      <span className="shrink-0 text-[#555]">{album.photoCount}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {route.view === 'album' && (
          <section>
            <div className="mb-4">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
                className="inline-block border border-[#111] bg-[#fff] px-2.5 py-1 text-xs hover:bg-[#111] hover:text-[#f4f3ef]"
              >
                &larr; back
              </a>
            </div>

            {loadingAlbum && <p className="text-xs text-[#555]">loading album...</p>}
            {albumError && (
              <div className="border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
                {albumError}
              </div>
            )}

            {!loadingAlbum && !albumError && activeAlbum && (
              <>
                <div className="mb-4 border-b border-[#111] pb-3">
                  <h1 className="text-base font-bold">{activeAlbum.title}</h1>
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
                          className={`border border-[#111] px-3 py-1 text-xs ${
                            active
                              ? 'bg-[#111] text-[#f4f3ef]'
                              : 'bg-[#fff] text-[#111] hover:bg-[#e9e7e0]'
                          }`}
                        >
                          {cat} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {categoryPhotos.length === 0 ? (
                  <div className="border border-[#999] bg-[#fff] p-4 text-xs text-[#555]">
                    no photos in {selectedCategory} yet.
                  </div>
                ) : (
                  <div className="columns-1 gap-4 sm:columns-2 md:columns-3">
                    {categoryPhotos.map((photo, idx) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="mb-4 block w-full break-inside-avoid border border-[#111] bg-[#fff] p-1 text-left hover:opacity-90"
                        aria-label={`Open ${photo.category} photo ${idx + 1}`}
                      >
                        <SafeImage
                          src={photo.imageUrl}
                          alt={photo.caption || `${activeAlbum.title} ${photo.category} ${idx + 1}`}
                          placeholderLabel="broken image url"
                          className="block h-auto w-full"
                        />
                        {photo.caption && (
                          <span className="block px-1 pt-1 text-[11px] text-[#444]">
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
      </main>

      <SpotifyPlayerBar embedUrl={spotifyEmbedUrl} />

      {lightboxIndex !== null && categoryPhotos.length > 0 && (
        <Lightbox
          photos={categoryPhotos}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onPrev={handlePrevPhoto}
          onNext={handleNextPhoto}
        />
      )}
    </div>
  );
}
