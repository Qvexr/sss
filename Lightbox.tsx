import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { PhotoItem } from './archiveTypes';
import {
  formatFileSize,
  formatPhotoCounter,
  getNextPhotoIndex,
  getPrevPhotoIndex,
} from './archive';

interface LightboxProps {
  albumName: string;
  category: string;
  photos: PhotoItem[];
  currentIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}

export function Lightbox({
  albumName,
  category,
  photos,
  currentIndex,
  onChangeIndex,
  onClose,
}: LightboxProps) {
  const touchStartX = useRef<number | null>(null);
  const total = photos.length;
  const current = photos[currentIndex];
  const canNavigate = total > 1;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight' && canNavigate) {
        onChangeIndex(getNextPhotoIndex(currentIndex, total));
      } else if (event.key === 'ArrowLeft' && canNavigate) {
        onChangeIndex(getPrevPhotoIndex(currentIndex, total));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [canNavigate, currentIndex, onChangeIndex, onClose, total]);

  if (!current) return null;

  const sizeLabel = formatFileSize(current.originalSizeBytes);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (!canNavigate || touchStartX.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 48) {
      if (delta < 0) {
        onChangeIndex(getNextPhotoIndex(currentIndex, total));
      } else {
        onChangeIndex(getPrevPhotoIndex(currentIndex, total));
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photograph viewer: ${current.title}`}
      className="fixed inset-0 z-50 bg-[#1a112b]/95 flex flex-col justify-between select-none text-white"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14 border-b border-[#cbb5f8]/30">
        <div className="min-w-0 flex items-baseline gap-2.5">
          <span className="font-display text-sm sm:text-base text-white truncate">{albumName}</span>
          <span className="text-xs font-semibold text-[#e1cffc] shrink-0">{category}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-semibold text-[#e1cffc] tabular-nums">
            {formatPhotoCounter(currentIndex, total)}
          </span>
          <a
            href={current.originalUrl}
            download={current.title}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open original full-resolution photograph"
            className="w-9 h-9 rounded-full border-2 border-[#cbb5f8] text-white hover:bg-[#cbb5f8] hover:text-[#35235c] transition-colors flex items-center justify-center"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            className="w-9 h-9 rounded-full border-2 border-[#cbb5f8] text-white hover:bg-[#cbb5f8] hover:text-[#35235c] transition-colors flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main image */}
      <div
        className="relative flex-1 flex items-center justify-center px-12 sm:px-20 py-4 min-h-0"
        onClick={onClose}
      >
        {canNavigate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex(getPrevPhotoIndex(currentIndex, total));
            }}
            aria-label="Previous photograph"
            className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full border-2 border-[#cbb5f8] bg-[#24163d]/85 text-white hover:bg-[#cbb5f8] hover:text-[#35235c] transition-colors flex items-center justify-center z-10"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        <img
          src={current.originalUrl}
          alt={current.title}
          onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-full object-contain rounded-lg"
        />

        {canNavigate && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex(getNextPhotoIndex(currentIndex, total));
            }}
            aria-label="Next photograph"
            className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full border-2 border-[#cbb5f8] bg-[#24163d]/85 text-white hover:bg-[#cbb5f8] hover:text-[#35235c] transition-colors flex items-center justify-center z-10"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom caption */}
      <div className="px-4 sm:px-6 h-12 border-t border-[#cbb5f8]/30 flex items-center justify-between gap-4">
        <p className="text-sm font-semibold text-white truncate">{current.title}</p>
        {(current.width || sizeLabel) && (
          <p className="text-xs font-semibold text-[#e1cffc] tabular-nums shrink-0">
            {current.width && current.height ? `${current.width}×${current.height}` : ''}
            {current.width && sizeLabel ? ' · ' : ''}
            {sizeLabel ?? ''}
          </p>
        )}
      </div>
    </div>
  );
}
