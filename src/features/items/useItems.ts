import { useAuth } from '@/lib/auth';
import { Events } from '@/lib/eventBus';
import { usePaginatedList } from '@/lib/usePaginatedList';

import type { InventoryEvidence } from '@/types';

export interface ItemEntry extends Partial<InventoryEvidence> {
  id: string;
  name: string;
  quantity: number | null;
  bin_id: string;
  bin_name: string;
  bin_icon: string;
  bin_color: string;
  bin_short_code?: string;
  area_name?: string;
  checked_out?: boolean | number;
}

export function usePaginatedItemList(search?: string, sort?: string, order?: 'asc' | 'desc', pageSize = 40, missingOnly = false) {
  const { activeLocationId } = useAuth();

  let basePath: string | null = null;
  if (activeLocationId) {
    const params = new URLSearchParams({ location_id: activeLocationId });
    if (missingOnly) params.set('status', 'missing');
    if (search?.trim()) {
      params.set('q', search.trim());
    }
    if (sort && sort !== 'alpha') {
      params.set('sort', sort);
    }
    if (order === 'desc') {
      params.set('sort_dir', 'desc');
    }
    basePath = `/api/items?${params.toString()}`;
  }

  const result = usePaginatedList<ItemEntry>(basePath, [Events.BINS, Events.CHECKOUTS], pageSize);

  return {
    items: result.items,
    error: result.error,
    totalCount: result.totalCount,
    isLoading: result.isLoading,
    isLoadingMore: result.isLoadingMore,
    hasMore: result.hasMore,
    loadMore: result.loadMore,
  };
}
