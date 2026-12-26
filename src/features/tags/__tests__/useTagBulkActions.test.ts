import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApiFetch = vi.fn();
const mockNotify = vi.fn();
vi.mock('@/lib/api', () => ({ apiFetch: (...a: unknown[]) => mockApiFetch(...a) }));
vi.mock('@/lib/eventBus', () => ({
  Events: { BINS: 'BINS', TAG_COLORS: 'TAG_COLORS' },
  notify: (...a: unknown[]) => mockNotify(...a),
}));
vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

import { useTagBulkActions } from '../useTagBulkActions';

describe('useTagBulkActions', () => {
  let clearSelection: () => void;
  type ToastArg = { message: string; variant?: 'error' | 'success' };
  let showToast: ReturnType<typeof vi.fn> & ((toast: ToastArg) => void);
  beforeEach(() => {
    vi.clearAllMocks();
    clearSelection = vi.fn();
    showToast = vi.fn() as ReturnType<typeof vi.fn> & ((toast: ToastArg) => void);
  });

  it('bulkDelete posts and toasts', async () => {
    mockApiFetch.mockResolvedValue({ tagsDeleted: 2, binsUpdated: 5, orphanedChildren: 1 });
    const { result } = renderHook(() => useTagBulkActions('loc-1', clearSelection, showToast));
    await act(() => result.current.bulkDelete(['a', 'b']));
    expect(mockApiFetch).toHaveBeenCalledWith('/api/tags/bulk-delete', { method: 'POST', body: { locationId: 'loc-1', tags: ['a', 'b'] } });
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ message: '2 Tags aus 5 Kisten gelöscht' }));
    expect(mockNotify).toHaveBeenCalledWith('BINS');
    expect(mockNotify).toHaveBeenCalledWith('TAG_COLORS');
  });

  it('bulkSetParent toasts', async () => {
    mockApiFetch.mockResolvedValue({ tagsUpdated: 3 });
    const { result } = renderHook(() => useTagBulkActions('loc-1', clearSelection, showToast));
    await act(() => result.current.bulkSetParent(['a', 'b', 'c'], 'group'));
    expect(mockApiFetch).toHaveBeenCalledWith('/api/tags/bulk-set-parent', { method: 'POST', body: { locationId: 'loc-1', tags: ['a', 'b', 'c'], parentTag: 'group' } });
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ message: 'Übergeordnetes Tag für 3 Tags gesetzt' }));
  });

  it('bulkSetColor toasts', async () => {
    mockApiFetch.mockResolvedValue({ tagsUpdated: 4 });
    const { result } = renderHook(() => useTagBulkActions('loc-1', clearSelection, showToast));
    await act(() => result.current.bulkSetColor(['a', 'b', 'c', 'd'], '#ff0000'));
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ message: 'Farbe für 4 Tags gesetzt' }));
  });

  it('bulkMerge toasts', async () => {
    mockApiFetch.mockResolvedValue({ tagsMerged: 1, binsUpdated: 3, childrenReassigned: 2 });
    const { result } = renderHook(() => useTagBulkActions('loc-1', clearSelection, showToast));
    await act(() => result.current.bulkMerge(['a', 'b'], 'unified'));
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ message: '2 Tags in 3 Kisten zu "unified" zusammengeführt' }));
  });
});
