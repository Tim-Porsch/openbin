import type { CSSProperties } from 'react';
import { Highlight } from '@/components/ui/highlight';
import { cn } from '@/lib/utils';
import type { BinItem } from '@/types';

export const MATCHING_ITEM_PREVIEW_LIMIT = 2;

/** Filter items to those whose names contain the active search query (case-insensitive). */
export function getMatchingItems(
  items: readonly BinItem[] | null | undefined,
  searchQuery: string,
): BinItem[] {
  const query = searchQuery.trim().toLowerCase();
  if (!query || !Array.isArray(items)) return [];
  return items.filter(
    (item) => typeof item?.name === 'string' && item.name.toLowerCase().includes(query),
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

  const visible = matches.slice(0, Math.max(1, maxItems));
  const remaining = matches.length - visible.length;

  return (
    // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
    <span
      id={id}
      role="list"
      aria-label="Matching items"
      className={cn(
        'flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-snug',
        className,
      )}
      style={style}
    >
      {visible.map((item, index) => (
        // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
        <span
          key={item.id}
          role="listitem"
          className="inline-flex min-w-0 max-w-full items-baseline gap-1"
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
              <span className="sr-only">, quantity {item.quantity}</span>
            </>
          )}
        </span>
      ))}
      {remaining > 0 && (
        // biome-ignore lint/a11y/useSemanticElements: inline preview must stay phrasing content inside card buttons
        <span role="listitem" className="shrink-0 tabular-nums opacity-75">
          <span aria-hidden="true">+{remaining}</span>
          <span className="sr-only">
            {remaining} more matching {remaining === 1 ? 'item' : 'items'}
          </span>
        </span>
      )}
    </span>
  );
}
