import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Area } from '@/types';
import { readRememberedQuickCaptureArea } from '../quickCaptureArea';
import { useQuickCaptureArea } from '../useQuickCaptureArea';

function area(id: string, locationId = 'loc-1'): Area {
  return {
    id,
    location_id: locationId,
    name: id,
    parent_id: null,
    bin_count: 0,
    descendant_bin_count: 0,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe('useQuickCaptureArea', () => {
  it('allows selecting an area even when no user id is available, without persisting', () => {
    const areas = [area('a1')];
    const { result, rerender } = renderHook(
      (props: { areas: Area[] }) =>
        useQuickCaptureArea({
          userId: undefined,
          locationId: 'loc-1',
          areas: props.areas,
          areasLoading: false,
        }),
      { initialProps: { areas } },
    );

    act(() => result.current.setAreaId('a1'));
    expect(result.current.areaId).toBe('a1');

    act(() => result.current.commitArea('a1'));
    expect(result.current.areaId).toBe('a1');
    expect(readRememberedQuickCaptureArea(undefined, 'loc-1')).toBeNull();
    rerender({ areas: [area('a1')] });
    expect(result.current.areaId).toBe('a1');
  });

  it('accepts a freshly created area before the list refresh and drops it if refresh omits it', () => {
    const { result, rerender } = renderHook(
      (props: { areas: Area[] }) =>
        useQuickCaptureArea({
          userId: 'u1',
          locationId: 'loc-1',
          areas: props.areas,
          areasLoading: false,
        }),
      { initialProps: { areas: [] as Area[] } },
    );

    act(() => {
      result.current.handleAreaCreated(area('new-area'));
      result.current.setAreaId('new-area');
    });
    expect(result.current.areaId).toBe('new-area');

    rerender({ areas: [area('new-area')] });
    expect(result.current.areaId).toBe('new-area');

    rerender({ areas: [area('other')] });
    expect(result.current.areaId).toBeNull();
  });
});
