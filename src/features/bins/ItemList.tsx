import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { type SortDirection, SortHeader } from '@/components/ui/sort-header';
import { useToast } from '@/components/ui/toast';
import { checkoutItem, returnItem } from '@/features/checkouts/useCheckouts';
import { addItemsToShoppingList, removeFromShoppingList } from '@/features/shopping-list/useShoppingList';
import { Events, notify } from '@/lib/eventBus';
import { cn } from '@/lib/utils';
import type { BinItem, ItemCheckout } from '@/types';
import { FoundItemButton } from './FoundItemButton';
import { InventoryStatus, possiblyMissing } from './InventoryStatus';
import { ItemListCheckoutRow } from './ItemListCheckoutRow';
import { ItemListPagination } from './ItemListPagination';
import { ItemListReadOnlyRow } from './ItemListReadOnlyRow';
import { ItemListRow } from './ItemListRow';
import { ACTIONS_COL_WIDTH, QTY_COL_WIDTH } from './itemListLayout';
import { type SortColumn, sortBinItems } from './itemListSort';
import { MissingItems } from './MissingItems';
import { removeItemFromBin, renameItem, reorderItems } from './useBins';
import { useItemPageSize } from './useItemPageSize';
import { useItemPagination } from './useItemPagination';

// Filter-search input appears once the bin has more than this many items.
// The page-size preference itself lives in Settings → Preferences → Display.
const FILTER_THRESHOLD = 15;

interface ItemListProps {
  initialFilter?: string;
  items: BinItem[];
  binId?: string;
  readOnly?: boolean;
  hideWhenEmpty?: boolean;
  hideHeader?: boolean;
  checkouts?: ItemCheckout[];
  onItemsChange?: (items: BinItem[]) => void;
  headerExtra?: React.ReactNode;
  /** Node rendered inside the card below items, separated by a subtle divider.
   *  When set, the card renders even if there are no items (so the slot stays visible). */
  footerSlot?: React.ReactNode;
  /** Custom text shown when there are no items and no footerSlot. */
  emptyMessage?: string;
}

export function ItemList({ items, binId, initialFilter = '', readOnly, hideWhenEmpty, hideHeader, checkouts = [], onItemsChange, headerExtra, footerSlot, emptyMessage }: ItemListProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const { showToast, updateToast } = useToast();
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(new Set());
  const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const deleteBatchRef = useRef<{ toastId: number; removed: Map<string, { item: BinItem; index: number }> } | null>(null);

  const checkoutMap = useMemo(() => {
    const map = new Map<string, ItemCheckout>();
    for (const co of checkouts) map.set(co.item_id, co);
    return map;
  }, [checkouts]);

  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const savedTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  function markSaved(itemId: string) {
    setSavedIds(prev => new Set(prev).add(itemId));
    const existing = savedTimersRef.current.get(itemId);
    if (existing) clearTimeout(existing);
    savedTimersRef.current.set(itemId, setTimeout(() => {
      setSavedIds(prev => { const next = new Set(prev); next.delete(itemId); return next; });
      savedTimersRef.current.delete(itemId);
    }, 600));
  }

  // View mode = binId set, parent doesn't control items.
  // Mutations update localItems immediately and persist quietly, skipping the full bin refetch.
  const viewMode = binId != null && !onItemsChange;
  const [localItems, setLocalItems] = useState(items);
  const prevItemsRef = useRef(items);
  if (items !== prevItemsRef.current) {
    prevItemsRef.current = items;
    setLocalItems(items);
  }
  const effectiveItems = viewMode ? localItems : items;

  const reorderTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const displayItems = useMemo(
    () => effectiveItems.filter((item) => !pendingDeleteIds.has(item.id)),
    [effectiveItems, pendingDeleteIds],
  );

  const [filterQuery, setFilterQuery] = useState(initialFilter);
  const showFilter = displayItems.length > FILTER_THRESHOLD || !!initialFilter;

  useEffect(() => {
    if (!showFilter) setFilterQuery('');
  }, [showFilter]);

  const filteredItems = useMemo(() => {
    if (!filterQuery) return displayItems;
    const lower = filterQuery.toLowerCase();
    return displayItems.filter((i) => i.name.toLowerCase().includes(lower));
  }, [displayItems, filterQuery]);

  const stale = (item: BinItem) => viewMode && !filterQuery && !checkoutMap.has(item.id) && possiblyMissing(item.inventory);
  const missing = filteredItems.filter(stale);
  const active = filteredItems.filter(item => !stale(item));
  const { pageSize } = useItemPageSize();
  const {
    page,
    setPage,
    totalPages,
    visibleItems,
    rangeStart,
    rangeEnd,
    jumpToLastPage,
  } = useItemPagination(active, pageSize, [filterQuery, sortColumn, sortDirection, pageSize]);

  // Jump to the last page whenever the upstream `items` count grows (i.e. the
  // parent/server added one). We intentionally watch the raw `items` prop, NOT
  // `effectiveItems` or `displayItems`: (a) adds only arrive via the prop in
  // both form- and view-mode, so `items` is the authoritative signal; (b)
  // `displayItems` grows when a pending delete is undone, and we must NOT jump
  // in that case — the user is actively trying to retrieve something, not add.
  const prevItemsLengthRef = useRef(items.length);
  useEffect(() => {
    if (items.length > prevItemsLengthRef.current) {
      jumpToLastPage();
    }
    prevItemsLengthRef.current = items.length;
  }, [items.length, jumpToLastPage]);

  const onItemsChangeRef = useRef(onItemsChange);
  onItemsChangeRef.current = onItemsChange;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const handleHeaderSort = useCallback((column: string, direction: SortDirection) => {
    if (column !== 'name' && column !== 'qty') return;
    setSortColumn(column);
    setSortDirection(direction);
    const source = viewMode ? localItems : items;
    const sorted = sortBinItems(source, column, direction);
    if (onItemsChange) {
      onItemsChange(sorted);
      return;
    }
    if (!binId) return;
    setLocalItems(sorted);
    if (reorderTimerRef.current) clearTimeout(reorderTimerRef.current);
    reorderTimerRef.current = setTimeout(() => {
      reorderItems(binId, sorted.map((i) => i.id), { quiet: true }).catch(() => {
        showToast({ message: 'Gegenstände konnten nicht sortiert werden', variant: 'error' });
      });
    }, 500);
  }, [items, localItems, viewMode, binId, onItemsChange, showToast]);

  async function handleSaveEdit(itemId: string, value: string, quantity: number | null) {
    const next = effectiveItems.map((i) => (i.id === itemId ? { ...i, name: value, quantity } : i));
    if (onItemsChange) {
      onItemsChange(next);
      markSaved(itemId);
      return;
    }
    if (!binId) return;
    setLocalItems(next);
    try {
      await renameItem(binId, itemId, value, quantity, { quiet: true });
      markSaved(itemId);
    } catch {
      setLocalItems(items);
      showToast({ message: 'Gegenstand konnte nicht aktualisiert werden', variant: 'error' });
    }
  }

  function handleDelete(itemId: string) {
    if (pendingDeleteIds.has(itemId)) return;
    const index = effectiveItems.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    // A draft can be submitted during the undo window. Keep its actual payload in sync.
    onItemsChange?.(effectiveItems.filter((item) => item.id !== itemId));
    // Snapshot at click time: if the item has an active checkout, the server's
    // FK CASCADE will remove the checkout row along with the item — we need to
    // nudge CHECKOUTS subscribers so the "N out" count refreshes.
    const hadCheckout = checkoutMap.has(itemId);
    setPendingDeleteIds((prev) => new Set(prev).add(itemId));

    const timerId = setTimeout(() => {
      pendingDeletesRef.current.delete(itemId);
      const batch = deleteBatchRef.current;
      if (batch) {
        batch.removed.delete(itemId);
        if (batch.removed.size === 0) deleteBatchRef.current = null;
      }
      if (onItemsChangeRef.current) {
        setPendingDeleteIds((prev) => { const next = new Set(prev); next.delete(itemId); return next; });
        return;
      }
      const next = itemsRef.current.filter((i) => i.id !== itemId);
      setLocalItems(next);
      if (binId) {
        removeItemFromBin(binId, itemId, { quiet: true })
          .then(() => {
            if (hadCheckout) notify(Events.CHECKOUTS);
          })
          .catch(() => {
            setLocalItems(itemsRef.current);
            setPendingDeleteIds((prev) => { const n = new Set(prev); n.delete(itemId); return n; });
            showToast({ message: 'Gegenstand konnte nicht gelöscht werden', variant: 'error' });
          });
      }
    }, 5000);
    pendingDeletesRef.current.set(itemId, timerId);

    // Coalesce into the active batch (if any) so rapid deletes share one toast
    // with a single Undo. The batch lives as long as any pending delete in it.
    const isNewBatch = !deleteBatchRef.current;
    const batch = deleteBatchRef.current ?? { toastId: 0, removed: new Map<string, { item: BinItem; index: number }>() };
    if (isNewBatch) deleteBatchRef.current = batch;
    batch.removed.set(itemId, { item: effectiveItems[index], index });

    const undo = () => {
      if (deleteBatchRef.current !== batch) return;
      const ids = Array.from(batch.removed.keys());
      if (onItemsChangeRef.current) {
        const restored = [...itemsRef.current];
        for (const entry of [...batch.removed.values()].reverse()) {
          if (!restored.some((item) => item.id === entry.item.id)) restored.splice(entry.index, 0, entry.item);
        }
        onItemsChangeRef.current(restored);
      }
      for (const id of ids) {
        const pending = pendingDeletesRef.current.get(id);
        if (pending != null) {
          clearTimeout(pending);
          pendingDeletesRef.current.delete(id);
        }
      }
      batch.removed.clear();
      if (deleteBatchRef.current === batch) deleteBatchRef.current = null;
      setPendingDeleteIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
    };

    const count = batch.removed.size;
    const addToList = () => {
      if (!binId) return;
      const names = Array.from(batch.removed.values(), ({ item }) => item.name);
      if (names.length === 0) return;
      void addItemsToShoppingList(binId, names)
        .then((entries) => {
          showToast({
            message: names.length === 1 ? 'Zur Einkaufsliste hinzugefügt' : `${names.length} zur Einkaufsliste hinzugefügt`,
            variant: 'success',
            action: {
              label: 'Rückgängig',
              onClick: () => {
                void Promise.all(entries.map((e) => removeFromShoppingList(e.id)));
              },
            },
          });
        })
        .catch(() => {
          showToast({ message: 'Hinzufügen zur Einkaufsliste fehlgeschlagen', variant: 'error' });
        });
    };
    const payload = {
      message: count === 1 ? 'Gegenstand entfernt' : `${count} Gegenstände entfernt`,
      duration: 5500,
      action: { label: 'Rückgängig', onClick: undo },
      secondaryAction: binId ? { label: count === 1 ? 'Zur Einkaufsliste' : 'Alle zur Einkaufsliste', onClick: addToList } : undefined,
    };
    if (isNewBatch) {
      batch.toastId = showToast(payload);
    } else {
      updateToast(batch.toastId, payload);
    }
  }

  async function handleCheckout(itemId: string) {
    if (!binId) return;
    try {
      await checkoutItem(binId, itemId);
      showToast({ message: 'Gegenstand ausgeliehen' });
    } catch {
      showToast({ message: 'Ausleihen fehlgeschlagen' });
    }
  }

  async function handleReturn(itemId: string) {
    if (!binId) return;
    try {
      await returnItem(binId, itemId);
      showToast({ message: 'Gegenstand zurückgegeben' });
    } catch {
      showToast({ message: 'Zurückgeben fehlgeschlagen' });
    }
  }

  useEffect(() => {
    const pending = pendingDeletesRef;
    const saved = savedTimersRef;
    const reorder = reorderTimerRef;
    return () => {
      for (const t of saved.current.values()) clearTimeout(t);
      clearTimeout(reorder.current);

      const entries = [...pending.current.entries()];
      deleteBatchRef.current = null;
      pending.current.clear();
      if (entries.length === 0) return;
      for (const [, timerId] of entries) clearTimeout(timerId);

      const ids = new Set(entries.map(([id]) => id));
      if (!onItemsChangeRef.current && binId) {
        for (const id of ids) {
          removeItemFromBin(binId, id, { quiet: true }).catch(() => {});
        }
      }
    };
  }, [binId]);

  function renderRow(item: BinItem, i: number) {
    const checkout = checkoutMap.get(item.id);
    let row: React.ReactNode;
    if (checkout) {
      row = (
        <ItemListCheckoutRow
          item={item}
          checkout={checkout}
          onReturn={!readOnly && binId ? () => handleReturn(item.id) : undefined}
          onDelete={!readOnly ? () => handleDelete(item.id) : undefined}
        />
      );
    } else if (readOnly) {
      row = <ItemListReadOnlyRow item={item} />;
    } else {
      row = (
        <ItemListRow
          text={item.name}
          quantity={item.quantity}
          saved={savedIds.has(item.id)}
          onCheckout={binId ? () => handleCheckout(item.id) : undefined}
          onSave={(value, qty) => handleSaveEdit(item.id, value, qty)}
          onDelete={() => handleDelete(item.id)}
        />
      );
    }
    return (
      <div key={item.id}>
        {i > 0 && <div className="h-px mx-3.5 bg-[var(--border-subtle)]" />}
        {row}
        {!checkout && item.inventory && (
          <div className="flex items-center justify-between gap-2 px-3.5 pb-2">
            <InventoryStatus evidence={item.inventory} />
            {filterQuery && binId && !readOnly && possiblyMissing(item.inventory) && (
              <FoundItemButton binId={binId} item={item} />
            )}
          </div>
        )}
      </div>
    );
  }

  if (hideWhenEmpty && items.length === 0) return null;

  const itemWord = displayItems.length === 1 ? 'Gegenstand' : 'Gegenstände';
  const headerCount = filterQuery
    ? `${filteredItems.length} von ${displayItems.length} ${displayItems.length === 1 ? 'Gegenstand' : 'Gegenständen'}`
    : `${displayItems.length} ${itemWord}`;
  const showSortHeaders = !readOnly && effectiveItems.length >= 2;
  // Only read-only lists can omit the qty column when every item lacks a quantity;
  // editable rows always keep their quantity inputs.
  const showQtyColumn = !readOnly || displayItems.some((item) => item.quantity != null);

  return (
    <div>
      {!hideHeader && (
        <div className="row-spread mb-2 min-h-8">
          <Label>
            {headerCount}
            {checkouts.length > 0 && ` · ${checkouts.length} ausgeliehen`}
          </Label>
          {headerExtra && <span className="inline-flex items-center gap-1.5">{headerExtra}</span>}
        </div>
      )}

      {showFilter && (
        <div className="mb-2">
          <SearchInput
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            onClear={filterQuery ? () => setFilterQuery('') : undefined}
            placeholder="Gegenstände filtern..."
            aria-label="Gegenstände filtern"
          />
          {filterQuery && hideHeader && (
            <div className="row-spread text-sm text-[var(--text-secondary)]">
              <output>{headerCount}</output>
              <button type="button" className="min-h-11 font-medium text-[var(--accent)]" onClick={() => setFilterQuery('')}>
                Alle Gegenstände anzeigen
              </button>
            </div>
          )}
        </div>
      )}

      {displayItems.length === 0 && !footerSlot ? (
        <p className="text-[14px] text-[var(--text-tertiary)] py-2">
          {emptyMessage ?? (readOnly ? 'Keine Gegenstände' : 'Noch keine Gegenstände — füge unten einen hinzu')}
        </p>
      ) : (
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-transparent overflow-hidden sm:border-[var(--border-flat)] sm:bg-[var(--bg-input)] max-sm:[&_button[aria-label='Gegenstandsaktionen']]:opacity-70">
          {displayItems.length > 0 && (
            <div className="row-tight min-h-[44px] px-3.5 py-2 border-b border-[var(--border-subtle)] bg-transparent sm:bg-[var(--bg-hover)]">
              {showSortHeaders ? (
                <>
                  <SortHeader label="Name" column="name" currentColumn={sortColumn} currentDirection={sortDirection} onSort={handleHeaderSort} className="flex-1" />
                  {showQtyColumn && (
                    <SortHeader label="Menge" column="qty" currentColumn={sortColumn} currentDirection={sortDirection} onSort={handleHeaderSort} defaultDirection="desc" className={cn(QTY_COL_WIDTH, 'justify-end')} />
                  )}
                </>
              ) : (
                <>
                  <span className="ui-col-header flex-1">Name</span>
                  {showQtyColumn && (
                    <span className={cn('ui-col-header', QTY_COL_WIDTH, 'text-right')}>Menge</span>
                  )}
                </>
              )}
              {!readOnly && (
                <span className={cn('ui-col-header', ACTIONS_COL_WIDTH, 'text-right')}>Aktionen</span>
              )}
            </div>
          )}
          {displayItems.length > 0 && (
            visibleItems.length === 0 && filterQuery ? (
              <p className="px-3.5 py-3 text-[14px] text-[var(--text-tertiary)] italic">
                Keine Gegenstände gefunden für „{filterQuery}“
              </p>
            ) : (
              <div key={page} className="animate-page-enter">
                {visibleItems.map(renderRow)}
              </div>
            )
          )}
          {missing.length > 0 && binId && <MissingItems items={missing} binId={binId} readOnly={readOnly}/>}
          {footerSlot && (
            <>
              {displayItems.length > 0 && <div className="h-px mx-3.5 bg-[var(--border-subtle)]" />}
              {footerSlot}
            </>
          )}
          <ItemListPagination
            page={page}
            totalPages={totalPages}
            totalCount={active.length}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            onPageChange={setPage}
            itemLabel={displayItems.length === 1 ? 'Gegenstand' : 'Gegenstände'}
          />
        </div>
      )}
    </div>
  );
}
