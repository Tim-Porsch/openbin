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
}: BinCompactCardProps) {
  const { theme } = useTheme();
  const Icon = resolveIcon(bin.icon);
  const [failed, setFailed] = useState<string>();
  const cover = bin.cover_photo_id;
  const fallback = getCardRenderProps(bin.color, '', theme);
  const queryActive = searchQuery.trim().length > 0;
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
      className={cn(
        'group relative h-full overflow-hidden flat-card rounded-[var(--radius-lg)] bin-card-shadow',
        selected && 'bin-selected-ring',
      )}
    >
      <button
        type="button"
        className="w-full h-full flex flex-col text-left focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-[var(--accent)] select-none"
        onClick={handleClick}
        aria-pressed={selectable ? selected : undefined}
        {...longPress}
      >
        <span
          className="relative grid place-items-center w-full aspect-[4/3] overflow-hidden bg-[var(--bg-input)]"
          style={fallback.style}
        >
          {cover && cover !== failed ? (
            <img
              src={getPhotoThumbUrl(cover)}
              loading="lazy"
              decoding="async"
              draggable={false}
              alt=""
              onError={() => setFailed(cover)}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
            />
          ) : (
            <Icon className="size-12 opacity-70" style={{ color: fallback.primaryColor }} strokeWidth={1.4} />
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
        <span className="flex flex-col w-full flex-1 p-3 gap-1.5">
          <span className="font-semibold text-[15px] leading-snug line-clamp-2 break-words">
            <Highlight text={bin.name} query={searchQuery} />
          </span>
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
          <span className="mt-auto pt-1.5 flex flex-wrap items-center gap-1 text-xs text-[var(--text-secondary)]">
            {isVisible?.('items') !== false && pluralize(bin.items.length, 'item')}
            <span className="ml-auto font-mono text-[11px] tracking-wide rounded px-1.5 py-0.5 bg-[var(--bg-input)]">
              {bin.short_code}
            </span>
          </span>
        </span>
      </button>
      {onSelect && (
        <button
          type="button"
          aria-label={`Select ${bin.name}`}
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
