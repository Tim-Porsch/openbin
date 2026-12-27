import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn, focusRing } from '@/lib/utils';
import type { CapturedPhoto } from './useCapture';

interface CapturedPhotoStripProps {
  photos: CapturedPhoto[];
  onView: (photoId: string) => void;
  onDelete?: (photoId: string) => void;
  disabled?: boolean;
  /** Larger thumbnails for the compact completion view. */
  size?: 'md' | 'lg';
  className?: string;
}

/**
 * Horizontally scrollable previews of the current capture session.
 * Tapping a preview opens it; the corner button removes it directly.
 */
export function CapturedPhotoStrip({
  photos,
  onView,
  onDelete,
  disabled,
  size = 'md',
  className,
}: CapturedPhotoStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const thumbClass = size === 'lg' ? 'h-14 w-14' : 'h-12 w-12';
  const deleteClass = size === 'lg' ? 'h-7 w-7' : 'h-6 w-6';

  // Keep the newest capture in view without jumping the page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to newest capture when the count changes
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, [photos.length]);

  return (
    <div
      ref={scrollRef}
      data-testid="captured-photo-strip"
      className={cn(
        'pointer-events-auto -mx-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      <ul aria-label="Aufgenommene Fotos" className="flex w-max items-center gap-2 px-3 py-1.5">
        {photos.map((photo, index) => (
          <li key={photo.id} className="relative shrink-0">
            <button
              type="button"
              onClick={() => onView(photo.id)}
              disabled={disabled}
              aria-label={`Foto ${index + 1} ansehen`}
              className={cn(
                focusRing,
                'block overflow-hidden rounded-[var(--radius-md)] border-2 border-white/40 bg-black/40 shadow-sm transition-[transform,border-color] active:scale-95 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-50',
                thumbClass,
              )}
            >
              <img
                src={photo.thumbnailUrl}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
              />
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(photo.id);
                }}
                disabled={disabled}
                aria-label={`Foto ${index + 1} löschen`}
                className={cn(
                  focusRing,
                  'absolute right-0 top-0 flex items-center justify-center rounded-bl-[var(--radius-sm)] rounded-tr-[var(--radius-md)] bg-black/80 text-white shadow-sm transition-colors hover:bg-[var(--destructive)] active:bg-[var(--destructive)] focus-visible:ring-offset-1 focus-visible:ring-offset-black disabled:opacity-50',
                  deleteClass,
                )}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.5} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
