import { Check, Images, Lock, MapPin, Pin } from 'lucide-react';
import { useState } from 'react';
import { Highlight } from '@/components/ui/highlight';
import { getPhotoThumbUrl } from '@/features/photos/usePhotos';
import { getCardRenderProps } from '@/lib/cardStyle';
import { resolveIcon } from '@/lib/iconMap';
import { useTheme } from '@/lib/theme';
import { cn, pluralize } from '@/lib/utils';
import type { BinCompactCardProps } from './BinCompactCard';
import { BinItemMatchPreview, getMatchingItems } from './BinItemMatchPreview';
import { useGalleryPhoto } from './galleryReturn';
import { useBinCardInteraction } from './useBinCardInteraction';

export function BinGalleryCard({
  bin,
  index,
  selected,
  selectable,
  onSelect,
  searchQuery = '',
  sort,
  filters,
  isVisible,
  compactOnMobile = false,
}: BinCompactCardProps & { compactOnMobile?: boolean }) {
  const { theme } = useTheme();
  const Icon = resolveIcon(bin.icon);
  const [failed, setFailed] = useState<string>();
  const cover = bin.cover_photo_id;
  const cardRef = useGalleryPhoto(cover ?? undefined, false);
  const fallback = getCardRenderProps(bin.color, '', theme);
  const queryActive = searchQuery.trim().length > 0;
  const preview = !queryActive && isVisible?.('items') !== false
    ? bin.items.slice(0, 3).map((item) => item.name).join(' · ')
    : '';
  const showPhoto = cover && cover !== failed;
  const matchingItems =
    queryActive && isVisible?.('items') !== false
      ? getMatchingItems(bin.items, searchQuery)
      : [];
  const { handleClick, longPress } = useBinCardInteraction({
    binId: bin.id,
    index,
    selectable,
    onSelect,
    searchQuery,
    sort,
    filters,
  });
  return (
    <div
      ref={cardRef}
      className={cn(
        'group relative h-full overflow-hidden flat-card rounded-[var(--radius-lg)] bin-card-shadow',
        selected && 'bin-selected-ring',
      )}
    >
      <button
        type="button"
        className={cn(
          'w-full h-full flex text-left focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-[var(--accent)] select-none',
          compactOnMobile ? 'items-center gap-3 p-2 sm:flex-col sm:gap-0 sm:p-0' : 'flex-col',
        )}
        onClick={handleClick}
        aria-pressed={selectable ? selected : undefined}
        {...longPress}
      >
        <span
          className={cn(
            'relative grid shrink-0 place-items-center overflow-hidden bg-[var(--accent)]/7',
            compactOnMobile ? 'size-[72px] rounded-[var(--radius-sm)] sm:h-auto sm:w-full sm:aspect-[16/10] sm:rounded-none' : 'w-full aspect-[4/3]',
          )}
          style={fallback.style}
        >
          {showPhoto ? (
            <img
              id={`gallery-photo-${bin.id}`}
              data-photo={cover}
              src={getPhotoThumbUrl(cover)}
              loading="lazy"
              decoding="async"
              draggable={false}
              alt=""
              onError={() => setFailed(cover)}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
            />
          ) : preview ? (
            <span className="flex min-w-0 flex-col items-center gap-2 px-3 text-center" style={{ color: fallback.primaryColor }}>
              <Icon className={cn('size-7 opacity-80', !bin.color && 'text-[var(--accent)]')} strokeWidth={1.6} />
              <span className={cn('line-clamp-2 text-[13px] leading-snug break-words', compactOnMobile && 'max-sm:hidden')}>{preview}</span>
            </span>
          ) : (
            <Icon className="size-10 opacity-70" style={{ color: fallback.primaryColor }} strokeWidth={1.4} />
          )}
          {Number(bin.photo_count) > 0 && (
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[11px] text-white">
              <Images className="size-3.5" />
              {bin.photo_count}
            </span>
          )}
          {(bin.is_pinned || bin.visibility === 'private') && (
            <span className="absolute top-2 right-2 flex gap-1.5 p-1.5 bg-black/65 rounded-full text-white">
              {!!bin.is_pinned && <Pin className="size-3.5" />}
              {bin.visibility === 'private' && <Lock className="size-3.5" />}
            </span>
          )}
        </span>
        <span className={cn('flex min-w-0 flex-col w-full flex-1 p-3 gap-1.5', compactOnMobile && 'max-sm:p-0 max-sm:pr-1 max-sm:gap-1')}>
          <span className="font-semibold text-[15px] leading-snug line-clamp-2 break-words">
            <Highlight text={bin.name} query={searchQuery} />
          </span>
          {compactOnMobile && preview && (
            <span className="truncate text-[13px] text-[var(--text-secondary)] sm:hidden">{preview}</span>
          )}
          {isVisible?.('area') !== false && bin.area_name && (
            <span className="flex items-center gap-1 text-[13px] text-[var(--text-secondary)]">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">
                <Highlight text={bin.area_name} query={searchQuery} />
              </span>
            </span>
          )}
          {matchingItems.length > 0 && (
            <BinItemMatchPreview
              matches={matchingItems}
              query={searchQuery}
              className="text-[var(--text-secondary)]"
            />
          )}
          <span className={cn('mt-auto pt-1.5 flex flex-wrap items-center gap-1 text-xs text-[var(--text-secondary)]', compactOnMobile && 'max-sm:hidden')}>
            {isVisible?.('items') !== false && pluralize(bin.items.length, 'Gegenstand', 'Gegenstände')}
            <span className="ml-auto font-mono text-[11px] tracking-wide rounded px-1.5 py-0.5 bg-[var(--bg-input)]">
              {bin.short_code}
            </span>
          </span>
        </span>
      </button>
      {onSelect && (
        <button
          type="button"
          aria-label={`Auswählen: ${bin.name}`}
          aria-pressed={!!selected}
          onClick={(e) => onSelect(bin.id, index, e.shiftKey)}
          className={cn(
            'absolute top-0 left-0 size-11 grid place-items-center transition-opacity',
            !selectable &&
              'pointer-events-none group-hover:pointer-events-auto opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
          )}
        >
          <span
            className={cn(
              'rounded-full size-6 border-2 border-white grid place-items-center text-white',
              selected ? 'bg-[var(--accent)]' : 'bg-black/40',
            )}
          >
            {selected && <Check className="size-4" />}
          </span>
        </button>
      )}
    </div>
  );
}
