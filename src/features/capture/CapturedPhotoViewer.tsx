import { ArrowLeft, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { cn, focusRing } from '@/lib/utils';
import type { CapturedPhoto } from './useCapture';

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
  const [index, setIndex] = useState(() => {
    const found = photos.findIndex((photo) => photo.id === initialPhotoId);
    return found >= 0 ? found : 0;
  });

  useEffect(() => {
    if (photos.length === 0) {
      onClose();
    } else if (index >= photos.length) {
      setIndex(photos.length - 1);
    }
  }, [photos.length, index, onClose]);

  const goPrev = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);
  const goNext = useCallback(() => {
    setIndex((current) => Math.min(photos.length - 1, current + 1));
  }, [photos.length]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft') goPrev();
      else if (event.key === 'ArrowRight') goNext();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, onClose]);

  const photo = photos[index];
  if (!photo) return null;
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${index + 1} von ${photos.length}`}
      className="absolute inset-0 z-40 flex flex-col bg-black"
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
          Foto {index + 1} von {photos.length}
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

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-3">
        <img
          key={photo.id}
          src={photo.thumbnailUrl}
          alt="Aufgenommenes Foto"
          className="animate-fade-in max-h-full max-w-full rounded-[var(--radius-md)] object-contain"
        />

        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              disabled={!hasPrev || disabled}
              aria-label="Vorheriges Foto"
              className={cn(overlayButtonClass, 'absolute left-2 top-1/2 -translate-y-1/2')}
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!hasNext || disabled}
              aria-label="Nächstes Foto"
              className={cn(overlayButtonClass, 'absolute right-2 top-1/2 -translate-y-1/2')}
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
