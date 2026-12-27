import { ArrowLeft, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { cn, focusRing } from '@/lib/utils';
import type { CapturedPhoto } from './useCapture';
import { useSnapCarousel } from './useSnapCarousel';

interface CapturedPhotoViewerProps {
  photos: CapturedPhoto[];
  initialPhotoId: string;
  onClose: () => void;
  onDelete: (photoId: string) => void;
  disabled?: boolean;
}

const overlayButtonClass = cn(
  focusRing,
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:bg-white/25 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
);

/** Full-screen viewer for captured photos that were not uploaded yet. */
export function CapturedPhotoViewer({
  photos,
  initialPhotoId,
  onClose,
  onDelete,
  disabled,
}: CapturedPhotoViewerProps) {
  const initialIndex = Math.max(
    0,
    photos.findIndex((photo) => photo.id === initialPhotoId),
  );
  const { scrollerRef, activeIndex, scrollToIndex, handleScroll } = useSnapCarousel({
    slideCount: photos.length,
    initialIndex,
  });
  const safeIndex = photos.length > 0 ? Math.min(activeIndex, photos.length - 1) : 0;

  useEffect(() => {
    if (photos.length === 0) {
      onClose();
    } else if (activeIndex > photos.length - 1) {
      scrollToIndex(photos.length - 1, 'auto');
    }
  }, [activeIndex, onClose, photos.length, scrollToIndex]);

  const goPrev = useCallback(() => {
    if (safeIndex > 0) scrollToIndex(safeIndex - 1, 'smooth');
  }, [safeIndex, scrollToIndex]);
  const goNext = useCallback(() => {
    if (safeIndex < photos.length - 1) scrollToIndex(safeIndex + 1, 'smooth');
  }, [photos.length, safeIndex, scrollToIndex]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft') goPrev();
      else if (event.key === 'ArrowRight') goNext();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, onClose]);

  const photo = photos[safeIndex];
  if (!photo) return null;
  const hasPrev = safeIndex > 0;
  const hasNext = safeIndex < photos.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${safeIndex + 1} von ${photos.length}`}
      className="absolute inset-0 z-40 flex flex-col overflow-hidden bg-black"
    >
      <header
        className="flex shrink-0 items-center justify-between gap-2 px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0.5rem))' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Zurück"
          className={overlayButtonClass}
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-[12px] font-medium tracking-wide text-white/90"
        >
          Foto {safeIndex + 1} von {photos.length}
        </div>

        <button
          type="button"
          onClick={() => onDelete(photo.id)}
          disabled={disabled}
          aria-label="Foto löschen"
          className={overlayButtonClass}
        >
          <Trash2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollerRef}
          data-testid="captured-photo-viewer-carousel"
          onScroll={handleScroll}
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((item, index) => (
            <div
              key={item.id}
              aria-hidden={index !== safeIndex}
              className="flex h-full w-full shrink-0 snap-center items-center justify-center px-2 pb-3"
            >
              <img
                src={item.thumbnailUrl}
                alt="Aufgenommenes Foto"
                draggable={false}
                className="max-h-full max-w-full rounded-[var(--radius-md)] object-contain"
              />
            </div>
          ))}
        </div>

        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              disabled={!hasPrev || disabled}
              aria-label="Vorheriges Foto"
              className={cn(
                overlayButtonClass,
                'absolute left-2 top-1/2 z-10 -translate-y-1/2',
              )}
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!hasNext || disabled}
              aria-label="Nächstes Foto"
              className={cn(
                overlayButtonClass,
                'absolute right-2 top-1/2 z-10 -translate-y-1/2',
              )}
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
