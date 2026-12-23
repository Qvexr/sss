import { useState } from 'react';
import { BookOpen, Camera, MessageCircle, Sliders } from 'lucide-react';
import Diary from './Diary.tsx';
import Messenger from './Messenger.tsx';
import type { AlbumSummary, StudioScope } from './types.ts';
import { isSafeHttpUrl } from './urls.ts';

interface PublicPagePreviewProps {
  page: Exclude<StudioScope, 'global'>;
  albums: AlbumSummary[];
  spotifyEmbedUrl: string | null;
  onNavigate?: (path: string) => void;
}

/**
 * Renders the real Sugumwah public page chrome and content inside Website Studio's
 * live preview canvas so admins edit against the actual layout, not a mock box.
 */
export default function PublicPagePreview({
  page,
  albums,
  spotifyEmbedUrl,
  onNavigate,
}: PublicPagePreviewProps) {
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
  };

  return (
    <div className="relative z-10 flex min-h-full flex-col justify-between text-[#023e8a]">
      <div>
        {/* Real Top Navigation Bar */}
        <header className="border-b-2 border-[#023e8a] bg-[#f2fbfe]/92 px-4 py-3 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 sm:gap-8">
            <button
              type="button"
              onClick={() => go('/')}
              className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight lowercase text-[#023e8a]"
            >
              sugumwah
            </button>

            <nav aria-label="Preview navigation" className="flex items-center gap-4 text-xs sm:gap-6">
              {(
                [
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'diary', label: 'Diary' },
                  { id: 'messages', label: 'Messaging' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(`/${item.id}`)}
                  className={`shrink-0 whitespace-nowrap underline-offset-4 ${
                    page === item.id ? 'font-semibold text-[#023e8a] underline' : 'text-[#023e8a]/70'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <span className="shrink-0 text-xs text-[#023e8a]/65">admin</span>
          </div>
        </header>

        {/* Real Page Body */}
        <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
          {page === 'home' && (
            <section className="flex min-h-[420px] flex-col items-center justify-center pb-10">
              <div className="w-full max-w-4xl">
                <h1
                  className="max-w-2xl text-xl leading-relaxed font-bold text-[#023e8a] sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  &ldquo;A fraction of my multidimensional love fit into a 2d screen&rdquo;
                </h1>

                <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-12">
                  <button
                    type="button"
                    onClick={() => go('/gallery')}
                    className="zine-card flex min-h-[210px] flex-col justify-between border-2 border-[#023e8a] bg-[#ffffff] p-5 text-left md:col-span-7"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Camera className="h-6 w-6 text-[#00b4d8]" strokeWidth={1.8} />
                        <h2 className="mt-4 text-xl font-bold text-[#023e8a]">Gallery</h2>
                        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#023e8a]/80">
                          Albums, digicam frames, phone snaps, and the photo studio.
                        </p>
                      </div>
                      <span className="border border-[#023e8a] bg-[#ade8f4] px-2 py-1 text-[11px] font-semibold text-[#023e8a] tabular-nums">
                        {albums.length} {albums.length === 1 ? 'album' : 'albums'}
                      </span>
                    </div>
                    <div className="mt-5 flex items-center gap-2">
                      {albums.slice(0, 3).map((album) =>
                        album.coverUrl && isSafeHttpUrl(album.coverUrl) && !failedCovers[album.id] ? (
                          <img
                            key={album.id}
                            src={album.coverUrl}
                            alt={album.title}
                            onError={() =>
                              setFailedCovers((prev) => ({ ...prev, [album.id]: true }))
                            }
                            className="h-12 w-16 border border-[#023e8a] object-cover"
                          />
                        ) : (
                          <div
                            key={album.id}
                            className="flex h-12 w-16 items-center justify-center border border-[#023e8a] bg-[#ade8f4]/40 text-[9px]"
                          >
                            photo
                          </div>
                        )
                      )}
                    </div>
                  </button>

                  <div className="flex flex-col gap-5 md:col-span-5">
                    <button
                      type="button"
                      onClick={() => go('/diary')}
                      className="zine-card flex items-start justify-between border-2 border-[#023e8a] bg-[#f3e8ca] p-5 text-left"
                    >
                      <div>
                        <BookOpen className="h-5 w-5 text-[#4a2d15]" strokeWidth={1.8} />
                        <h2 className="mt-3 text-lg font-bold text-[#2b190b]">Diary</h2>
                        <p className="mt-1 text-xs text-[#5c4023]">
                          Parchment pages in pixel ink.
                        </p>
                      </div>
                      <span className="font-pixel text-base text-[#5c4023]">Book &amp; Quill</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => go('/messages')}
                      className="zine-card flex items-start justify-between border-2 border-[#023e8a] bg-[#ade8f4] p-5 text-left"
                    >
                      <div>
                        <MessageCircle className="h-5 w-5 text-[#023e8a]" strokeWidth={1.8} />
                        <h2 className="mt-3 text-lg font-bold text-[#023e8a]">Messaging</h2>
                        <p className="mt-1 text-xs text-[#023e8a]/85">
                          A quiet room for sugupa and suguma.
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#023e8a]">private</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {page === 'gallery' && (
            <section>
              <div className="mb-6 flex flex-col gap-3 border-b-2 border-[#023e8a] pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-lg font-bold text-[#023e8a] sm:text-2xl">
                    &ldquo;photos stuck in the moments when time felt too fast&rdquo;
                  </h1>
                  <p className="mt-1 text-xs text-[#023e8a]/75 tabular-nums">
                    {albums.length} published {albums.length === 1 ? 'album' : 'albums'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 border-2 border-[#023e8a] bg-[#ffffff] px-3 py-1.5 text-xs font-semibold text-[#023e8a]">
                  <Sliders className="h-3.5 w-3.5" />
                  Photo Studio
                </span>
              </div>
              {albums.length === 0 ? (
                <div className="border-2 border-[#023e8a] bg-[#fff] p-5 text-xs">
                  No published albums yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
                  {albums.map((album) => (
                    <div
                      key={album.id}
                      className="border-2 border-[#023e8a] bg-[#fff] p-2"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden border border-[#023e8a]/40 bg-[#ade8f4]/30">
                        {album.coverUrl && isSafeHttpUrl(album.coverUrl) && !failedCovers[album.id] ? (
                          <img
                            src={album.coverUrl}
                            alt={album.title}
                            onError={() =>
                              setFailedCovers((prev) => ({ ...prev, [album.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px]">
                            no cover
                          </div>
                        )}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
                        <span className="truncate font-bold">{album.title}</span>
                        <span className="shrink-0 text-[#023e8a]/75 tabular-nums">
                          {album.photoCount}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {page === 'diary' && <Diary />}

          {page === 'messages' && <Messenger />}
        </main>
      </div>

      {/* Home pet companions preview */}
      {page === 'home' && (
        <div className="flex items-end justify-between px-5 pb-3 pt-4">
          <div className="flex flex-col items-center gap-1">
            <img
              src="/assets/aistudio/pixel_cat_32945147.png"
              alt="Arlene"
              className="pixelated h-14 w-14 object-contain"
            />
            <span className="font-pixel text-base text-[#023e8a]">Arlene</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <img
              src="/assets/aistudio/pixel_dog_5996eda2.png"
              alt="Tiki"
              className="pixelated h-14 w-14 object-contain"
            />
            <span className="font-pixel text-base text-[#023e8a]">Tiki</span>
          </div>
        </div>
      )}

      {/* Render the real Spotify embed in the preview, matching App.tsx.
          The editor canvas clips/scales this fixed bar as part of the simulated viewport. */}
      {spotifyEmbedUrl && isSafeHttpUrl(spotifyEmbedUrl) && (
        <div
          className="fixed right-0 bottom-0 left-0 z-40 border-t-2 border-[#023e8a] bg-[#ade8f4] px-2 py-1.5"
          aria-label="Spotify playlist player preview"
        >
          <div className="mx-auto max-w-5xl">
            <iframe
              title="Sugumwah Spotify Playlist Preview"
              src={spotifyEmbedUrl}
              width="100%"
              height="80"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              className="block w-full bg-[#023e8a]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
