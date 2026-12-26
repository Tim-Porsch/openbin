import { ArrowRightLeft, ClipboardList, Hash, PackageOpen, Sparkles, Trash2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Crossfade } from '@/components/ui/crossfade';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadMoreSentinel } from '@/components/ui/load-more-sentinel';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { Skeleton } from '@/components/ui/skeleton';
import { SkeletonList } from '@/components/ui/skeleton-list';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth';
import { type BulkAction, BulkActionBar } from '@/lib/bulk/BulkActionBar';
import { useBulkSelection } from '@/lib/bulk/useBulkSelection';
import { useTerminology } from '@/lib/terminology';
import { useDebounce } from '@/lib/useDebounce';
import { useMountOnOpen } from '@/lib/useMountOnOpen';
import { usePermissions } from '@/lib/usePermissions';
import { useTableSearchParams } from '@/lib/useTableSearchParams';
import { cn } from '@/lib/utils';
import { type ItemSortColumn, ItemTableView } from './ItemTableView';
import { MissingItemsReview } from './MissingItemsReview';
import { useItemBulkActions } from './useItemBulkActions';
import { usePaginatedItemList } from './useItems';

const BulkDeleteItemsDialog = lazy(() =>
  import('./BulkDeleteItemsDialog').then((m) => ({ default: m.BulkDeleteItemsDialog })),
);
const BulkCheckoutItemsDialog = lazy(() =>
  import('./BulkCheckoutItemsDialog').then((m) => ({ default: m.BulkCheckoutItemsDialog })),
);
const BulkMoveItemsDialog = lazy(() =>
  import('./BulkMoveItemsDialog').then((m) => ({ default: m.BulkMoveItemsDialog })),
);
const BulkQuantityDialog = lazy(() =>
  import('./BulkQuantityDialog').then((m) => ({ default: m.BulkQuantityDialog })),
);

export function ItemsPage() {
  const { activeLocationId } = useAuth();
  const [params, setParams] = useSearchParams();
  const missingOnly = params.get('status') === 'missing';
  function toggleReview() {
    const next = new URLSearchParams(params);
    if (missingOnly) next.delete('status');
    else next.set('status', 'missing');
    setParams(next);
  }
  // Never reuse loaded rows or bulk selections across locations or review mode.
  return <ItemsContent key={`${activeLocationId}:${missingOnly}`} missingOnly={missingOnly} toggleReview={toggleReview} />;
}

function ItemsContent({ missingOnly, toggleReview }: { missingOnly: boolean; toggleReview: () => void }) {
  const t = useTerminology();
  const { search, sortColumn, sortDirection, setSearch, setSort } = useTableSearchParams<ItemSortColumn>('alpha');
  const debouncedSearch = useDebounce(search, 300);
  const { items, totalCount, isLoading, isLoadingMore, hasMore, loadMore, error } = usePaginatedItemList(
    debouncedSearch,
    missingOnly ? 'bin' : sortColumn,
    missingOnly ? 'asc' : sortDirection,
    40,
    missingOnly,
  );

  const { showToast } = useToast();
  const { canWrite } = usePermissions();
  const { selectedIds, selectable, toggleSelect, clearSelection } = useBulkSelection({
    items,
    resetDeps: [debouncedSearch, sortColumn, sortDirection],
  });
  const { bulkDelete, bulkCheckout, bulkMove, bulkQuantity, isBusy } = useItemBulkActions(clearSelection, showToast);

  const [openDialog, setOpenDialog] = useState<'delete' | 'checkout' | 'move' | 'quantity' | null>(null);
  const deleteMounted = useMountOnOpen(openDialog === 'delete');
  const checkoutMounted = useMountOnOpen(openDialog === 'checkout');
  const moveMounted = useMountOnOpen(openDialog === 'move');
  const quantityMounted = useMountOnOpen(openDialog === 'quantity');

  const ids = [...selectedIds];

  const actions: BulkAction[] = [
    { id: 'delete', icon: Trash2, label: 'Löschen', onClick: () => setOpenDialog('delete'), group: 'primary', danger: true },
    { id: 'checkout', icon: Sparkles, label: 'Ausleihen', onClick: () => setOpenDialog('checkout'), group: 'primary' },
    { id: 'move', icon: ArrowRightLeft, label: 'Verschieben', onClick: () => setOpenDialog('move'), group: 'more' },
    { id: 'quantity', icon: Hash, label: 'Menge festlegen', onClick: () => setOpenDialog('quantity'), group: 'more' },
  ];

  return (
    <div className={cn('page-content-wide', missingOnly && 'pb-20 lg:pb-0')}>
      <PageHeader title="Gegenstände" />

      {(totalCount > 0 || search || missingOnly) && (
        <div className="space-y-2">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={search ? () => setSearch('') : undefined}
            placeholder="Gegenstände suchen…"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" className="min-h-11" variant={missingOnly ? 'default' : 'outline'}
              aria-pressed={missingOnly} onClick={toggleReview}>
              Möglicherweise fehlend{missingOnly && !isLoading && !error ? ` (${totalCount})` : ''}
            </Button>
            {missingOnly && <Button type="button" variant="ghost" onClick={toggleReview}>Alle Gegenstände</Button>}
          </div>
          {missingOnly && totalCount > 0 && (
            <p className="text-sm text-[var(--text-secondary)]">
              Bei wiederholten Foto-Prüfungen nicht gesehen. Ausgeliehene Gegenstände werden nicht berücksichtigt.
              {canWrite && ` Tippe erst auf „Gefunden“, wenn du den Gegenstand in der angegebenen ${t.bin} siehst.`}
            </p>
          )}
        </div>
      )}

      <Crossfade
        isLoading={isLoading && items.length === 0}
        skeleton={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-full rounded-[var(--radius-sm)]" />
            <div className="flat-card rounded-[var(--radius-md)] overflow-hidden">
              <div className="flex items-center gap-3 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-hover)]">
                <Skeleton className="h-4 w-10 flex-[2]" />
                <Skeleton className="h-4 w-8 shrink-0" />
                <Skeleton className="h-4 w-8 flex-1" />
              </div>
              <SkeletonList count={6} className="gap-0">
                {(i) => (
                  <div className={cn('px-3 py-2.5 flex items-center gap-3', i < 5 && 'border-b border-[var(--border-subtle)]')}>
                    <Skeleton className={cn('h-4 flex-[2]', i % 3 === 0 ? 'w-2/3' : i % 3 === 1 ? 'w-1/2' : 'w-3/5')} />
                    <Skeleton className="h-4 w-6 shrink-0" />
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <Skeleton className="h-5 w-5 rounded-[var(--radius-xs)] shrink-0" />
                      <Skeleton className={cn('h-4', i % 2 === 0 ? 'w-1/2' : 'w-2/5')} />
                    </div>
                  </div>
                )}
              </SkeletonList>
            </div>
          </div>
        }
      >
        {error && !items.length ? (
          <p role="alert" className="text-sm text-[var(--destructive)]">{error}</p>
        ) : missingOnly && !items.length && !search ? (
          <EmptyState icon={ClipboardList} title="Keine Gegenstände zu prüfen" subtitle="Derzeit sind keine Gegenstände als möglicherweise fehlend markiert." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={search ? ClipboardList : PackageOpen}
            title={search ? 'Keine Gegenstände passen zu deiner Suche' : 'Noch keine Gegenstände'}
            subtitle={search ? 'Versuche einen anderen Suchbegriff' : `Gegenstände, die du zu ${t.bins} hinzufügst, erscheinen hier.`}
            variant={search ? 'search' : undefined}
          >
            {!search && (
              <Link to="/bins">
                <Button variant="secondary" size="sm">{t.Bins} durchsuchen</Button>
              </Link>
            )}
          </EmptyState>
        ) : missingOnly ? (
          <>
            <MissingItemsReview items={items} query={debouncedSearch} canWrite={canWrite} />
            <LoadMoreSentinel hasMore={hasMore} isLoadingMore={isLoadingMore} onLoadMore={loadMore} />
          </>
        ) : (
          <div className={cn(selectable && 'pb-16')}>
            <ItemTableView
              items={items}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              onSortChange={setSort}
              searchQuery={debouncedSearch}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              loadMore={loadMore}
              selectable={selectable}
              selectedIds={selectedIds}
              onSelect={toggleSelect}
            />
          </div>
        )}
      </Crossfade>

      {selectable && canWrite && (
        <BulkActionBar
          selectedCount={selectedIds.size}
          onClear={clearSelection}
          isBusy={isBusy}
          actions={actions}
          selectionLabel={`${selectedIds.size} ${selectedIds.size === 1 ? 'Gegenstand' : 'Gegenstände'} ausgewählt`}
        />
      )}

      {deleteMounted && (
        <Suspense fallback={null}>
          <BulkDeleteItemsDialog
            open={openDialog === 'delete'}
            onOpenChange={(v) => (v ? setOpenDialog('delete') : setOpenDialog(null))}
            count={selectedIds.size}
            onConfirm={() => bulkDelete(ids)}
          />
        </Suspense>
      )}
      {checkoutMounted && (
        <Suspense fallback={null}>
          <BulkCheckoutItemsDialog
            open={openDialog === 'checkout'}
            onOpenChange={(v) => (v ? setOpenDialog('checkout') : setOpenDialog(null))}
            count={selectedIds.size}
            onConfirm={() => bulkCheckout(ids)}
          />
        </Suspense>
      )}
      {moveMounted && (
        <Suspense fallback={null}>
          <BulkMoveItemsDialog
            open={openDialog === 'move'}
            onOpenChange={(v) => (v ? setOpenDialog('move') : setOpenDialog(null))}
            selectedIds={ids}
            onApply={bulkMove}
          />
        </Suspense>
      )}
      {quantityMounted && (
        <Suspense fallback={null}>
          <BulkQuantityDialog
            open={openDialog === 'quantity'}
            onOpenChange={(v) => (v ? setOpenDialog('quantity') : setOpenDialog(null))}
            selectedIds={ids}
            onApply={bulkQuantity}
          />
        </Suspense>
      )}
    </div>
  );
}
