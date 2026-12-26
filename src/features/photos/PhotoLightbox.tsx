import { ChevronLeft, ChevronRight, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { prefersReducedMotion } from '@/lib/reducedMotion';
import { cn } from '@/lib/utils';
import type { Photo } from '@/types';
import { getPhotoUrl } from './usePhotos';

interface PhotoLightboxProps {
  photos: Photo[];
  initialIndex: number;
  onClose: () => void;
  onDelete?: (photo: Photo) => void;
}

const SWIPE_THRESHOLD = 50;

export function PhotoLightbox({ photos, initialIndex, onClose, onDelete }: PhotoLightboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [animating, setAnimating] = useState<'enter' | 'exit' | null>(null);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [reducedMotion] = useState(prefersReducedMotion);

  // Swipe tracking
  const touchStartX = useRef(0);
  const touchDeltaX = useRef(0);
  const isSwiping = useRef(false);

  const photo = photos[currentIndex];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < photos.length - 1;
  const showNav = photos.length > 1;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => setAnimating('enter'));
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = overflow;
    };
  }, []);

  const handleClose = useCallback(() => {
    if (reducedMotion) {
      onClose();
      return;
    }
    setAnimating('exit');
    setTimeout(onClose, 200);
  }, [onClose, reducedMotion]);

  const goPrev = useCallback(() => {
    setZoomed(false);
    setCurrentIndex((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setZoomed(false);
    setCurrentIndex((i) => Math.min(photos.length - 1, i + 1));
  }, [photos.length]);

  // Re-focus container when it should be the active modal (e.g. after delete dialog closes)
  useEffect(() => {
    if (animating !== 'exit') {
      containerRef.current?.focus();
    }
  }, [animating, currentIndex, photos.length]);

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      switch (e.key) {
        case 'Escape':
          handleClose();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          goPrev();
          break;
        case 'ArrowRight':
          e.preventDefault();
          goNext();
          break;
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleClose, goPrev, goNext]);

  // Touch swipe handlers
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length > 1) return;
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
    isSwiping.current = false;
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (e.touches.length > 1) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
    if (Math.abs(touchDeltaX.current) > 10) {
      isSwiping.current = true;
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    if (!isSwiping.current) return;
    if (touchDeltaX.current > SWIPE_THRESHOLD) {
      goPrev();
    } else if (touchDeltaX.current < -SWIPE_THRESHOLD) {
      goNext();
    }
    isSwiping.current = false;
  }, [goPrev, goNext]);

  // Keep index in bounds if a photo is deleted
  useEffect(() => {
    if (photos.length === 0) {
      handleClose();
    } else if (currentIndex >= photos.length) {
      setCurrentIndex(photos.length - 1);
    }
  }, [photos.length, currentIndex, handleClose]);

  if (!photo) return null;

  const show = animating === 'enter';
  const duration = reducedMotion ? 'duration-0' : 'duration-200';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${currentIndex + 1} von ${photos.length}: ${photo.filename}`}
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex items-center justify-center outline-none"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={zoomed ? undefined : onTouchEnd}
    >
      {/* Backdrop */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: backdrop overlay dismisses lightbox on click */}
      <div
        role="presentation"
        className={cn(
          'fixed inset-0 bg-[var(--overlay-heavy)] transition-opacity',
          duration,
          show ? 'opacity-100' : 'opacity-0',
        )}
        onClick={handleClose}
      />

      {/* Content */}
      <div
        className={cn(
          'relative z-[70] flex flex-col items-center w-full max-w-[96vw] px-1 transition-all',
          duration,
          show ? 'opacity-100 scale-100' : 'opacity-0 scale-95',
        )}
      >
        {/* Top action bar */}
        <div className="absolute top-2 right-4 flex gap-2 z-10">
          <Button
            variant="ghost"
            size="icon"
            aria-label={zoomed ? 'Verkleinern' : 'Vergrößern'}
            className="size-10 bg-[var(--overlay-button)] text-white hover:bg-[var(--overlay-button-hover)]"
            onClick={() => setZoomed(!zoomed)}
          >
            {zoomed ? <ZoomOut /> : <ZoomIn />}
          </Button>
          {onDelete && (
            <Tooltip content="Foto löschen" side="bottom">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDelete(photo)}
                aria-label="Foto löschen"
                className="rounded-[var(--radius-sm)] h-10 w-10 bg-[var(--overlay-button)] text-white hover:bg-[var(--overlay-button-hover)] hover:text-[var(--destructive)]"
              >
                <Trash2 className="h-5 w-5" />
              </Button>
            </Tooltip>
          )}
          <Tooltip content="Schließen" side="bottom">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label="Schließen"
              className="rounded-[var(--radius-sm)] h-10 w-10 bg-[var(--overlay-button)] text-white hover:bg-[var(--overlay-button-hover)]"
            >
              <X className="h-5 w-5" />
            </Button>
          </Tooltip>
        </div>

        {/* Image */}
        <div className={zoomed ? 'h-[85dvh] w-full overflow-auto overscroll-contain' : 'max-w-full'}>
          <img
            src={getPhotoUrl(photo.id)}
            alt={photo.filename}
            className={
              zoomed
                ? 'w-[200%] max-w-none select-none'
                : 'max-h-[85dvh] max-w-full rounded-[var(--radius-lg)] object-contain select-none'
            }
            draggable={false}
          />
        </div>
        {/* Prev/Next arrow buttons */}
        {showNav && (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={goPrev}
              disabled={!hasPrev}
              aria-label="Vorheriges Foto"
              className={cn(
                'absolute left-2 top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] h-10 w-10 bg-[var(--overlay-button)] text-white hover:bg-[var(--overlay-button-hover)] transition-opacity',
                !hasPrev && 'opacity-30 pointer-events-none',
              )}
            >
              <ChevronLeft className="h-6 w-6" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={goNext}
              disabled={!hasNext}
              aria-label="Nächstes Foto"
              className={cn(
                'absolute right-2 top-1/2 -translate-y-1/2 rounded-[var(--radius-sm)] h-10 w-10 bg-[var(--overlay-button)] text-white hover:bg-[var(--overlay-button-hover)] transition-opacity',
                !hasNext && 'opacity-30 pointer-events-none',
              )}
            >
              <ChevronRight className="h-6 w-6" />
            </Button>
          </>
        )}

        {/* Dot indicators */}
        {showNav && (
          <nav className="flex gap-1.5 mt-4" aria-label="Foto-Navigation">
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-current={i === currentIndex ? 'true' : undefined}
                aria-label={`Zu Foto ${i + 1}${i === currentIndex ? ' (aktuell)' : ''}`}
                onClick={() => {
                  setZoomed(false);
                  setCurrentIndex(i);
                }}
                className={cn(
                  'w-2 h-2 rounded-full transition-all duration-200',
                  i === currentIndex ? 'bg-white scale-125' : 'bg-white/40 hover:bg-white/60',
                )}
              />
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
