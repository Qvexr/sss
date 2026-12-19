import type { Album, SiteSettings } from './archiveTypes';
import { getAlbumPhotoCounts } from './archive';
import { ArchiveImage } from './ArchiveImage';
import { PeekingBunny, SittingBunny, SoftCloud, TulipDuo } from './BunnyDecor';
import { MusicPlayerBox } from './MusicPlayerBox';

interface HomeViewProps {
  settings: SiteSettings;
  albums: Album[];
  onOpenAlbum: (albumId: string) => void;
  onOpenAdmin: () => void;
}

export function HomeView({
  settings,
  albums,
  onOpenAlbum,
  onOpenAdmin,
}: HomeViewProps) {
  const firstAlbumCover = albums[0]?.coverUrl || settings.vinylCoverUrl;

  return (
    <main className="min-h-screen w-full px-5 sm:px-10 py-6 sm:py-9 flex flex-col justify-between">
      {/* Centered cloud-lavender title banner */}
      <div className="w-full max-w-5xl mx-auto flex justify-center pt-1 pb-8 sm:pb-10">
        <div className="relative bunny-title-card px-8 sm:px-12 py-4 sm:py-5 overflow-hidden text-center max-w-full">
          <SoftCloud className="w-24 h-12 absolute -left-4 top-2 pointer-events-none" />
          <SoftCloud className="w-24 h-12 absolute -right-4 top-2 pointer-events-none" />
          <h1 className="relative z-10 font-display text-2xl sm:text-[32px] font-semibold text-[#b45ec9] leading-tight">
            {settings.homeTitle || 'Our own little museum :>'}
          </h1>
        </div>
      </div>

      {/* Main layout: start straight with the two albums ("day one" & "zeroth") + vinyl Spotify player */}
      <div className="w-full max-w-5xl mx-auto flex-1 flex flex-col lg:flex-row lg:items-end justify-between gap-12 lg:gap-8">
        <div className="flex flex-col gap-7 sm:gap-8">
          {albums.map((album, index) => {
            const counts = getAlbumPhotoCounts(album);
            return (
              <button
                key={album.id}
                type="button"
                onClick={() => onOpenAlbum(album.id)}
                className="group flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-7 text-left self-start"
                aria-label={`Open album ${album.name}`}
              >
                <div className="relative">
                  <div className="bunny-photo-shell w-[188px] h-[188px] sm:w-[228px] sm:h-[228px] shrink-0">
                    <div className="bunny-photo-well w-full h-full">
                      {album.coverUrl ? (
                        <ArchiveImage
                          src={album.coverUrl}
                          alt={album.name}
                          loading="eager"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#f8f0fc]" />
                      )}
                    </div>
                  </div>
                  {index === 0 ? (
                    <SittingBunny className="w-16 h-16 absolute -bottom-3 -right-4 sm:right-auto sm:-left-5 pointer-events-none drop-shadow-sm" />
                  ) : (
                    <TulipDuo className="w-12 h-11 absolute -bottom-2 -right-3 pointer-events-none" />
                  )}
                </div>

                <div className="relative inline-flex flex-col items-start gap-1.5 pt-4 sm:pt-0">
                  {index === 0 && (
                    <PeekingBunny className="w-12 h-11 absolute -top-5 sm:-top-8 left-3 pointer-events-none z-10" />
                  )}
                  <span className="bunny-pill relative z-0 px-7 sm:px-9 py-2.5 text-xl sm:text-[24px] font-semibold tracking-wide inline-block">
                    {album.name}
                  </span>
                  <span className="text-xs font-bold text-[#8470ad] px-2 tabular-nums">
                    {counts.total === 0
                      ? 'empty · tap to add'
                      : `${counts.total} ${counts.total === 1 ? 'photo' : 'photos'}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom right: spinning vinyl + Spotify playlist player */}
        <div className="w-full lg:w-auto flex lg:justify-end pt-2 lg:pb-2">
          <MusicPlayerBox
            settings={settings}
            fallbackCoverUrl={firstAlbumCover}
            onOpenAdmin={onOpenAdmin}
          />
        </div>
      </div>

      {/* Quiet bottom bar to add/manage photos */}
      <div className="w-full max-w-5xl mx-auto pt-10 flex items-center justify-start gap-2.5">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="bunny-pill-plain px-4 py-1.5 text-xs font-semibold text-[#7b65aa]"
        >
          add photos &amp; edit
        </button>
      </div>
    </main>
  );
}
