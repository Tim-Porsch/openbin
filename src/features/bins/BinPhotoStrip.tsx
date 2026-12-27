import { ChevronLeft, ChevronRight, MapPin, Star } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/components/ui/toast';
import { PhotoLightbox } from '@/features/photos/PhotoLightbox';
import { getPhotoUrl } from '@/features/photos/usePhotos';
import { apiFetch } from '@/lib/api';
import { cn, pluralize } from '@/lib/utils';
import type { Bin, Photo } from '@/types';
import { useGalleryPhoto } from './galleryReturn';
import { notifyBinsChanged } from './useBins';

export function BinPhotoStrip({
  bin,
  photos,
  canSetCover,
}: {
  bin: Bin;
  photos: Photo[];
  canSetCover: boolean;
}) {
  const { showToast } = useToast();
  const [active, setActive] = useState<string>();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const ordered = [...photos]
    .reverse()
    .sort((a, b) => Number(b.id === bin.cover_photo_id) - Number(a.id === bin.cover_photo_id));
  const index = Math.max(
    0,
    ordered.findIndex((p) => p.id === active),
  );
  const photo = ordered[index];
  const photoRef = useGalleryPhoto(photo?.id, true);
  if (!photo) return null;
  const pinned = photo.id === bin.pinned_photo_id;
  async function changeCover() {
    setSaving(true);
    try {
      await apiFetch(`/api/bins/${bin.id}/cover`, {
        method: 'PUT',
        body: { photoId: pinned ? null : photo.id },
      });
      notifyBinsChanged();
      setActive(undefined);
      showToast({ message: pinned ? 'Automatisches Titelbild aktiviert' : 'Titelbild gespeichert' });
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Titelbild konnte nicht aktualisiert werden' });
    } finally {
      setSaving(false);
    }
  }
  const control =
    'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/55 text-white size-10 grid place-items-center hover:bg-black/80';
  return (
    <section aria-label="Fotos" className="mb-4 min-w-0">
      <div className="flex items-center gap-3 text-[13px] text-[var(--text-secondary)] mb-2">
        {bin.area_name && (
          <span className="flex items-center min-w-0 gap-1">
            <MapPin className="size-4 shrink-0" />
            <span className="truncate">{bin.area_name}</span>
          </span>
        )}
        <span className="font-mono">{bin.short_code}</span>
        <span className="ml-auto whitespace-nowrap">{pluralize(bin.items.length, 'Gegenstand', 'Gegenstände')}</span>
      </div>
      <div ref={photoRef} className="relative overflow-hidden rounded-[var(--radius-lg)] bg-black/90">
        <button
          type="button"
          aria-label={`Foto ${index + 1} von ${ordered.length} vergrößern`}
          className="block w-full h-[clamp(170px,30dvh,350px)] lg:h-auto lg:aspect-[4/3] touch-pan-y"
          onClick={() => setOpen(true)}
          onTouchStart={(e) => {
            const t = e.touches[0];
            start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const from = start.current;
            start.current = null;
            if (!from) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - from.x;
            if (Math.abs(dx) > Math.max(45, Math.abs(t.clientY - from.y)))
              setActive(ordered[index - Math.sign(dx)]?.id ?? photo.id);
          }}
        >
          <img
            className="size-full object-contain"
            src={getPhotoUrl(photo.id)}
            alt={photo.filename}
            draggable={false}
          />
        </button>
        {index > 0 && (
          <button
            type="button"
            aria-label="Vorheriges Foto"
            onClick={() => setActive(ordered[index - 1].id)}
            className={cn(control, 'left-2')}
          >
            <ChevronLeft />
          </button>
        )}
        {index < ordered.length - 1 && (
          <button
            type="button"
            aria-label="Nächstes Foto"
            onClick={() => setActive(ordered[index + 1].id)}
            className={cn(control, 'right-2')}
          >
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 min-h-10">
        <div className="flex items-center overflow-x-auto">
          {ordered.length > 1 &&
            ordered.map((p, i) => (
              <button
                type="button"
                key={p.id}
                aria-label={`Foto ${i + 1} anzeigen`}
                aria-current={index === i}
                className="grid place-items-center h-10 w-6 shrink-0"
                onClick={() => setActive(p.id)}
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    index === i ? 'bg-[var(--accent)]' : 'bg-[var(--text-secondary)] opacity-40',
                  )}
                />
              </button>
            ))}
        </div>
        {canSetCover && (
          <button
            type="button"
            disabled={saving}
            onClick={changeCover}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-[var(--text-secondary)] h-10 hover:text-[var(--text-primary)]"
          >
            <Star className={cn('size-4', pinned && 'fill-current text-[var(--accent)]')} />
            {pinned ? 'Automatisches Titelbild' : 'Als Titelbild festlegen'}
          </button>
        )}
      </div>
      {open &&
        createPortal(
          <PhotoLightbox photos={ordered} initialIndex={index} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </section>
  );
}
