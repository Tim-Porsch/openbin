import { X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { cn, focusRing } from '@/lib/utils';
import type { CapturedPhoto } from './useCapture';
import { useSnapCarousel } from './useSnapCarousel';

interface CapturedPhotoGalleryProps {
  photos: CapturedPhoto[];
  onView: (photoId: string) => void;
  onDelete?: (photoId: string) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Large, swipeable gallery for the finish view. Native horizontal scroll-snap
 * handles touch gestures; position dots and delete buttons stay keyboard
 * accessible. New photos are scrolled into view automatically.
 */
export function CapturedPhotoGallery({
  photos,
  onView,
  onDelete,
  disabled,
  className,
}: CapturedPhotoGalleryProps) {
  const { scrollerRef, activeIndex, setActiveIndex, scrollToIndex, handleScroll } =
    useSnapCarousel({
      slideCount: photos.length,
      initialIndex: photos.length - 1,
    });
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const previousPhotosRef = useRef<CapturedPhoto[] | null>(null);

  useLayoutEffect(() => {
    const previous = previousPhotosRef.current;
    previousPhotosRef.current = photos;
    if (photos.length === 0) {
      setActiveIndex(0);
      return;
    }
    if (!previous) {
      scrollToIndex(photos.length - 1, 'auto');
      return;
    }
    if (photos.length > previous.length) {
      // A newly captured/imported photo should be shown right away.
      scrollToIndex(photos.length - 1, 'auto');
      return;
    }
    const currentIndex = activeIndexRef.current;
    const previousActive = previous[currentIndex];
    if (!previousActive) return;
    const nextIndex = photos.findIndex((photo) => photo.id === previousActive.id);
    if (nextIndex >= 0) {
      if (nextIndex !== currentIndex) scrollToIndex(nextIndex, 'auto');
      return;
    }
    scrollToIndex(Math.min(currentIndex, photos.length - 1), 'auto');
  }, [photos, scrollToIndex, setActiveIndex]);

  if (photos.length === 0) return null;

  return (
    <div className={cn('capture-finish__gallery', className)}>
      <div
        ref={scrollerRef}
        data-testid="captured-photo-gallery"
        onScroll={handleScroll}
        className="capture-finish__gallery-scroller flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="relative flex h-full w-full shrink-0 snap-center items-center justify-center"
          >
            <button
              type="button"
              onClick={() => onView(photo.id)}
              disabled={disabled}
              aria-label={`Foto ${index + 1} ansehen`}
              className={cn(
                focusRing,
                'flex h-full w-full items-center justify-center overflow-hidden rounded-[var(--radius-lg)] bg-black/45 disabled:opacity-60',
              )}
            >
              <img
                src={photo.thumbnailUrl}
                alt=""
                draggable={false}
                className="max-h-full max-w-full object-contain"
              />
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(photo.id)}
                disabled={disabled}
                aria-label={`Foto ${index + 1} löschen`}
                className={cn(
                  focusRing,
                  'absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white shadow-sm transition-colors hover:bg-[var(--destructive)] active:bg-[var(--destructive)] focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-50',
                )}
              >
                <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
              </button>
            )}
          </div>
        ))}
      </div>

      {photos.length > 1 && (
        <fieldset
          aria-label="Fotoauswahl"
          className="m-0 flex min-w-0 shrink-0 items-center justify-center gap-0.5 border-0 p-0 pt-1"
        >
          {photos.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => scrollToIndex(index, 'smooth')}
              disabled={disabled}
              aria-label={`Foto ${index + 1} anzeigen`}
              aria-current={index === activeIndex ? 'true' : undefined}
              className={cn(
                focusRing,
                'flex h-7 w-6 items-center justify-center rounded-full disabled:opacity-50',
              )}
            >
              <span
                className={cn(
                  'capture-finish__gallery-dot block h-1.5 rounded-full transition-all',
                  index === activeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/45',
                )}
              />
            </button>
          ))}
        </fieldset>
      )}
    </div>
  );
}
