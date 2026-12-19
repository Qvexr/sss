import { useMemo, useState } from 'react';
import { Camera, ImagePlus, Smartphone } from 'lucide-react';
import type { Album, PhotoCategory, PhotoItem } from './archiveTypes';
import { getAlbumPhotoCounts } from './archive';
import { ArchiveImage } from './ArchiveImage';
import { SittingBunny, TulipDuo } from './BunnyDecor';

type FilterTab = 'ALL' | PhotoCategory;

interface AlbumViewProps {
  album: Album;
  onBack: () => void;
  onOpenAdmin: () => void;
  onOpenPhoto: (photos: PhotoItem[], index: number, label: string) => void;
}

export function AlbumView({
  album,
  onBack,
  onOpenAdmin,
  onOpenPhoto,
}: AlbumViewProps) {
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const counts = getAlbumPhotoCounts(album);

  const visiblePhotos = useMemo(() => {
    if (filter === 'ALL') return album.photos;
    return album.photos.filter((photo) => photo.category === filter);
  }, [album.photos, filter]);

  const showFilterTabs = counts.digicam > 0 && counts.phone > 0;

  return (
    <main className="min-h-screen w-full px-5 sm:px-10 py-6 sm:py-8">
      <div className="max-w-5xl mx-auto">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="bunny-pill-plain px-4 py-1.5 text-sm font-semibold"
          >
            ← back
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="bunny-pill-plain px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#b45ec9]" aria-hidden="true" />
            <span>add photos</span>
          </button>
        </div>

        {/* Cover + Album name in soft lavender shell */}
        <section className="bunny-shell p-2.5 mb-8">
          <div className="bunny-inner p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
            <div className="bunny-photo-well w-28 h-28 sm:w-36 sm:h-36 shrink-0">
              <ArchiveImage
                src={album.coverUrl}
                alt={album.name}
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#b45ec9] leading-tight">
                {album.name}
              </h1>
              <p className="mt-1.5 text-sm font-semibold text-[#7a64a6] tabular-nums">
                {counts.total} {counts.total === 1 ? 'photo' : 'photos'}
                {showFilterTabs ? ` · ${counts.digicam} digicam · ${counts.phone} phone` : ''}
              </p>
            </div>
            <TulipDuo className="hidden sm:block w-12 h-11 shrink-0 self-end" />
          </div>
        </section>

        {/* Optional filter tabs (shown when both digicam & phone photos exist) */}
        {showFilterTabs && (
          <div
            role="tablist"
            aria-label="Photo categories"
            className="flex flex-wrap items-center gap-2.5 mb-7"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'ALL'}
              onClick={() => setFilter('ALL')}
              className={`bunny-tab px-4 py-1.5 text-sm font-semibold whitespace-nowrap ${
                filter === 'ALL' ? 'bunny-pill-solid' : 'bunny-pill-plain text-[#6a569e]'
              }`}
            >
              all ({counts.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'DIGICAM'}
              onClick={() => setFilter('DIGICAM')}
              className={`bunny-tab px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                filter === 'DIGICAM' ? 'bunny-pill-solid' : 'bunny-pill-plain text-[#6a569e]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>digicam ({counts.digicam})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'PHONE'}
              onClick={() => setFilter('PHONE')}
              className={`bunny-tab px-4 py-1.5 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                filter === 'PHONE' ? 'bunny-pill-solid' : 'bunny-pill-plain text-[#6a569e]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>phone ({counts.phone})</span>
            </button>
          </div>
        )}

        {/* Pure photo gallery — URLs always render strictly as clean images */}
        <section>
          {visiblePhotos.length === 0 ? (
            <div className="bunny-shell p-2.5 max-w-md mx-auto my-8">
              <div className="bunny-inner p-9 text-center">
                <SittingBunny className="w-16 h-16 mx-auto mb-2" />
                <p className="font-display text-xl text-[#b45ec9]">
                  no photos in {album.name} yet
                </p>
                <p className="mt-2 text-xs font-semibold text-[#7b65aa] leading-relaxed">
                  {album.id === 'day-one'
                    ? 'upload photos 1352–1377 from your phone or paste their URLs.'
                    : album.id === 'zeroth'
                      ? 'upload photos 1401–1504 from your phone or paste their URLs.'
                      : 'upload photos from your phone or paste image URLs.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="mt-5 bunny-pill-solid px-6 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
                >
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  <span>add photos</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              aria-label={`${album.name} gallery`}
              className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-7"
            >
              {visiblePhotos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    onOpenPhoto(
                      visiblePhotos,
                      index,
                      filter === 'ALL' ? photo.category : filter
                    )
                  }
                  className="group w-full text-left block"
                  aria-label={`View photo ${photo.title}`}
                >
                  <div className="bunny-photo-shell aspect-square w-full !p-1.5 sm:!p-2">
                    <div className="bunny-photo-well w-full h-full">
                      <ArchiveImage
                        src={photo.thumbnailUrl}
                        alt={photo.title}
                        loading={index < 6 ? 'eager' : 'lazy'}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
