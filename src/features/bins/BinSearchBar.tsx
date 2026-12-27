import { SlidersHorizontal, Sparkles } from 'lucide-react';
import type { CSSProperties, Ref } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DismissibleBadge } from '@/components/ui/dismissible-badge';
import { SearchInput } from '@/components/ui/search-input';
import { Tooltip } from '@/components/ui/tooltip';
import type { Terminology } from '@/lib/terminology';
import type { Area } from '@/types';
import type { BinFilters } from './useBins';

interface BinSearchBarProps {
  search: string;
  setSearch: (v: string) => void;
  filters: BinFilters;
  setFilters: (v: BinFilters | ((prev: BinFilters) => BinFilters)) => void;
  clearAll: () => void;
  areas: Area[];
  getTagStyle: (tag: string) => CSSProperties | undefined;
  activeCount: number;
  hasBadges: boolean;
  onOpenFilter: () => void;
  onAskAi?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  t: Terminology;
}

export function BinSearchBar({
  search,
  setSearch,
  filters,
  setFilters,
  clearAll,
  areas,
  getTagStyle,
  activeCount,
  hasBadges,
  onOpenFilter,
  onAskAi,
  inputRef,
  t,
}: BinSearchBarProps) {
  const showClear = hasBadges || Boolean(search);
  return (
    <div className="flex items-center gap-2.5">
      <SearchInput
        ref={inputRef}
        data-shortcut-search
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        enterKeyHint="search"
        placeholder="Suchen…"
        aria-label={`${t.Bins} durchsuchen`}
        containerClassName="flex-1"
        onClear={showClear ? clearAll : undefined}
        clearLabel={hasBadges ? 'Suche und Filter zurücksetzen' : 'Suche zurücksetzen'}
      >
        {hasBadges && (
          <div className="row-tight overflow-x-auto scrollbar-hide min-w-0 shrink">
            {filters.tags.map((tag) => (
              <DismissibleBadge
                key={`tag-${tag}`}
                onDismiss={() => setFilters({ ...filters, tags: filters.tags.filter((t2) => t2 !== tag) })}
                ariaLabel={`Tag-Filter ${tag} entfernen`}
                style={getTagStyle(tag)}
              >
                {tag}
              </DismissibleBadge>
            ))}
            {filters.tags.length >= 2 && (
              <Badge variant="outline" className="py-0.5 shrink-0 text-[11px] text-[var(--text-tertiary)]">
                {filters.tagMode === 'all' ? 'Alle Tags' : 'Ein Tag'}
              </Badge>
            )}
            {filters.areas.map((areaKey) => {
              const areaName = areaKey === '__unassigned__' ? 'Nicht zugeordnet' : areas.find((a) => a.id === areaKey)?.name ?? areaKey;
              return (
                <DismissibleBadge
                  key={`area-${areaKey}`}
                  onDismiss={() => setFilters({ ...filters, areas: filters.areas.filter((a) => a !== areaKey) })}
                  ariaLabel={`${t.Area}-Filter ${areaName} entfernen`}
                >
                  {areaName}
                </DismissibleBadge>
              );
            })}
            {filters.hasItems && (
              <DismissibleBadge onDismiss={() => setFilters({ ...filters, hasItems: false })} ariaLabel="Filter „Mit Gegenständen“ entfernen">
                Mit Gegenständen
              </DismissibleBadge>
            )}
            {filters.hasNotes && (
              <DismissibleBadge onDismiss={() => setFilters({ ...filters, hasNotes: false })} ariaLabel="Filter „Mit Notizen“ entfernen">
                Mit Notizen
              </DismissibleBadge>
            )}
            {filters.needsOrganizing && (
              <DismissibleBadge onDismiss={() => setFilters({ ...filters, needsOrganizing: false })} ariaLabel="Filter „Zu sortieren“ entfernen">
                Zu sortieren
              </DismissibleBadge>
            )}
          </div>
        )}
      </SearchInput>
      <Tooltip content="Filtern" side="bottom">
        <Button
          variant="secondary"
          size="icon"
          onClick={onOpenFilter}
          className="shrink-0 relative rounded-[var(--radius-sm)]"
          aria-label={`${t.Bins} filtern`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {activeCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full bg-[var(--accent)] text-[10px] font-bold text-white flex items-center justify-center px-1">
              {activeCount}
            </span>
          )}
        </Button>
      </Tooltip>
      {onAskAi && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onAskAi}
          className="lg:hidden shrink-0 h-11 gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[12px] bg-[var(--ai-accent)]/10 dark:bg-[var(--ai-accent)]/20 text-[var(--ai-accent)] hover:bg-[var(--ai-accent)]/15 dark:hover:bg-[var(--ai-accent)]/28 active:bg-[var(--ai-accent)]/20 dark:active:bg-[var(--ai-accent)]/35 dark:border dark:border-[var(--ai-accent)]/25 ai-shimmer"
          aria-label="KI fragen"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">KI fragen</span>
        </Button>
      )}
    </div>
  );
}
