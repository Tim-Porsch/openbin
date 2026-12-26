import type { CSSProperties } from 'react';
import { Highlight } from '@/components/ui/highlight';
import { cn } from '@/lib/utils';
import type { BinItem } from '@/types';
import { possiblyMissing } from './InventoryStatus';

export const MATCHING_ITEM_PREVIEW_LIMIT = 2;

type ItemAvailability = 'checked_out' | 'possibly_missing' | null;

function availabilityOf(item: BinItem): ItemAvailability {
  if (item.checked_out) return 'checked_out';
  if (possiblyMissing(item.inventory)) return 'possibly_missing';
  return null;
}

function prioritizeAvailable(items: readonly BinItem[]): BinItem[] {
  return [...items].sort(
    (a, b) => Number(availabilityOf(a) !== null) - Number(availabilityOf(b) !== null),
  );
}

/** Filter items to those whose names contain the active search query (case-insensitive). */
export function getMatchingItems(
  items: readonly BinItem[] | null | undefined,
  searchQuery: string,
): BinItem[] {
  const query = searchQuery.trim().toLowerCase();
  if (!query || !Array.isArray(items)) return [];
  return prioritizeAvailable(
    items.filter(
      (item) => typeof item?.name === 'string' && item.name.toLowerCase().includes(query),
    ),
  );
}

interface BinItemMatchPreviewProps {
  /** Matching items already filtered by `getMatchingItems`. */
  matches: readonly BinItem[];
  query: string;
  maxItems?: number;
  id?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Concise preview of item names (and quantities) that match the active search.
 * Renders nothing when there are no matching items.
 */
export function BinItemMatchPreview({
  matches,
  query,
  maxItems = MATCHING_ITEM_PREVIEW_LIMIT,
  id,
  className,
  style,
}: BinItemMatchPreviewProps) {
  if (matches.length === 0) return null;

  const visible = prioritizeAvailable(matches).slice(0, Math.max(1, maxItems));
  const remaining = matches.length - visible.length;

  return (
    // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
    <span
      id={id}
      role="list"
      aria-label="Passende Gegenstände"
      className={cn(
        'flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-snug',
        className,
      )}
      style={style}
    >
      {visible.map((item, index) => {
        const availability = availabilityOf(item);
        return (
          // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
          <span
            key={item.id}
            role="listitem"
            className="inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-1"
          >
            {index > 0 && (
              <span aria-hidden="true" className="shrink-0 opacity-60">
                ·
              </span>
            )}
            <span className="min-w-0 truncate">
              <Highlight text={item.name} query={query} />
            </span>
            {item.quantity != null && (
              <>
                <span aria-hidden="true" className="shrink-0 tabular-nums opacity-75">
                  ×{item.quantity}
                </span>
                <span className="sr-only">, Menge {item.quantity}</span>
              </>
            )}
            {availability && (
              <span className="shrink-0 rounded bg-[var(--bg-input)] px-1 text-[10px] font-medium leading-tight text-[var(--text-secondary)]">
                {availability === 'checked_out' ? 'Ausgeliehen' : 'Möglicherweise fehlend'}
              </span>
            )}
          </span>
        );
      })}
      {remaining > 0 && (
        // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
        <span role="listitem" className="shrink-0 tabular-nums opacity-75">
          <span aria-hidden="true">+{remaining}</span>
          <span className="sr-only">
            {remaining === 1 ? '1 weiterer passender Gegenstand' : `${remaining} weitere passende Gegenstände`}
          </span>
        </span>
      )}
    </span>
  );
}
