import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventName } from '@/lib/eventBus';
import { Events } from '@/lib/eventBus';

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  apiFetch: mocks.apiFetch,
}));

import { useListData, usePagedList, usePaginatedList } from '../useListQuery';

const EVENTS: EventName[] = [Events.BINS];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function queueFetch<T>() {
  const d = deferred<T>();
  let signal: AbortSignal | undefined;
  mocks.apiFetch.mockImplementationOnce(
    (_path: string, options?: { signal?: AbortSignal }) => {
      signal = options?.signal;
      return d.promise;
    },
  );
  return {
    ...d,
    get signal() {
      return signal;
    },
  };
}

async function resolveFetch<T>(fetch: ReturnType<typeof queueFetch<T>>, value: T) {
  await act(async () => {
    fetch.resolve(value);
    await fetch.promise;
  });
}

async function rejectFetch<T>(
  fetch: { promise: Promise<T>; reject: (reason?: unknown) => void },
  reason: unknown,
) {
  await act(async () => {
    fetch.reject(reason);
    await fetch.promise.catch(() => {});
  });
}

async function dispatchRefresh() {
  await act(async () => {
    window.dispatchEvent(new Event(Events.BINS));
  });
}

function resetMock() {
  mocks.apiFetch.mockReset();
}

describe('useListData', () => {
  it('fetches all pages for full inventory consumers', async () => {
    const first = queueFetch();
    const second = queueFetch();
    const { result } = renderHook(() => useListData<number>('/api/bins?location_id=a', EVENTS, undefined, true));
    await resolveFetch(first, { results: Array.from({ length: 200 }, (_, i) => i), count: 201 });
    expect(mocks.apiFetch.mock.calls[1][0]).toContain('offset=200');
    await resolveFetch(second, { results: [200], count: 201 });
    expect(result.current.data).toHaveLength(201);
  });

  beforeEach(resetMock);

  it('never exposes stale data when switching paths, even on the first render', async () => {
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender } = renderHook(({ path }) => useListData<string>(path, EVENTS), {
      initialProps: { path: '/api/bins/a' },
    });

    expect(result.current.isLoading).toBe(true);
    await resolveFetch(first, { results: ['a-photo'], count: 1 });
    expect(result.current.data).toEqual(['a-photo']);
    expect(result.current.isLoading).toBe(false);

    const second = queueFetch<{ results: string[]; count: number }>();
    rerender({ path: '/api/bins/b' });

    // Before the new effect/fetch settles, old bin data must already be hidden.
    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(first.signal?.aborted).toBe(true);

    await resolveFetch(second, { results: ['b-photo'], count: 1 });
    expect(result.current.data).toEqual(['b-photo']);
    expect(result.current.isLoading).toBe(false);
  });

  it('keeps showing data during same-path background refreshes', async () => {
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result } = renderHook(() => useListData<string>('/api/bins/a', EVENTS));

    await resolveFetch(first, { results: ['old'], count: 1 });

    const refresh = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();

    expect(result.current.data).toEqual(['old']);
    expect(result.current.isLoading).toBe(false);
    expect(refresh.signal?.aborted).toBe(false);

    await resolveFetch(refresh, { results: ['new'], count: 1 });
    expect(result.current.data).toEqual(['new']);
  });

  it('aborts in-flight requests on path change and unmount and ignores stale responses', async () => {
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender, unmount } = renderHook(
      ({ path }) => useListData<string>(path, EVENTS),
      { initialProps: { path: '/api/bins/a' } },
    );

    const second = queueFetch<{ results: string[]; count: number }>();
    rerender({ path: '/api/bins/b' });
    expect(first.signal?.aborted).toBe(true);

    // Resolving the aborted request must not overwrite the new path's state.
    await resolveFetch(first, { results: ['stale'], count: 1 });
    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(true);

    await resolveFetch(second, { results: ['fresh'], count: 1 });
    expect(result.current.data).toEqual(['fresh']);

    const third = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();
    expect(third.signal?.aborted).toBe(false);

    unmount();
    expect(third.signal?.aborted).toBe(true);
  });

  it('ignores aborted rejections and uses a German fallback for unknown errors', async () => {
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender } = renderHook(
      ({ path }) => useListData<string>(path, EVENTS),
      { initialProps: { path: '/api/bins/a' } },
    );

    const second = queueFetch<{ results: string[]; count: number }>();
    rerender({ path: '/api/bins/b' });
    await rejectFetch(first, new Error('stale'));
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await rejectFetch(second, null);
    expect(result.current.error).toBe('Laden fehlgeschlagen');
    expect(result.current.isLoading).toBe(false);
  });

  it('returns empty state for null path', () => {
    const { result } = renderHook(() => useListData<string>(null, EVENTS));
    expect(result.current.data).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe('usePaginatedList', () => {
  beforeEach(resetMock);

  it('aborts in-flight loadMore on path change and resets isLoadingMore/ref', async () => {
    const initial = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender } = renderHook(
      ({ path }) => usePaginatedList<string>(path, EVENTS, 2),
      { initialProps: { path: '/api/items/a' } },
    );

    await resolveFetch(initial, { results: ['a1', 'a2'], count: 4 });
    expect(result.current.hasMore).toBe(true);

    const more = queueFetch<{ results: string[]; count: number }>();
    act(() => result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);

    const nextPath = queueFetch<{ results: string[]; count: number }>();
    rerender({ path: '/api/items/b' });

    expect(more.signal?.aborted).toBe(true);
    expect(result.current.isLoadingMore).toBe(false);

    // Old loadMore resolving late must not append or change loading state.
    await resolveFetch(more, { results: ['stale'], count: 4 });
    expect(result.current.isLoadingMore).toBe(false);

    await resolveFetch(nextPath, { results: ['b1', 'b2'], count: 4 });
    expect(result.current.items).toEqual(['b1', 'b2']);
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('resets loadMore state on refresh and ignores a stale finally after a new loadMore', async () => {
    const initial = queueFetch<{ results: string[]; count: number }>();
    const { result } = renderHook(() => usePaginatedList<string>('/api/items', EVENTS, 2));
    await resolveFetch(initial, { results: ['1', '2'], count: 4 });

    const more1 = queueFetch<{ results: string[]; count: number }>();
    act(() => result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);

    const refreshed = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();
    expect(more1.signal?.aborted).toBe(true);
    expect(result.current.isLoadingMore).toBe(false);
    await resolveFetch(refreshed, { results: ['10', '20'], count: 4 });

    const more2 = queueFetch<{ results: string[]; count: number }>();
    act(() => result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);

    // The aborted first loadMore settles while the second one is in flight.
    await rejectFetch(more1, new Error('stale'));
    expect(result.current.isLoadingMore).toBe(true);
    expect(result.current.error).toBeNull();

    // A duplicate loadMore is still blocked by the ref.
    act(() => result.current.loadMore());
    expect(mocks.apiFetch).toHaveBeenCalledTimes(4);

    await resolveFetch(more2, { results: ['30', '40'], count: 4 });
    expect(result.current.items).toEqual(['10', '20', '30', '40']);
    expect(result.current.isLoadingMore).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });

  it('aborts initial and loadMore requests on unmount', async () => {
    const initial = queueFetch<{ results: string[]; count: number }>();
    const { result, unmount } = renderHook(() => usePaginatedList<string>('/api/items', EVENTS, 2));
    await resolveFetch(initial, { results: ['1', '2'], count: 4 });

    const more = queueFetch<{ results: string[]; count: number }>();
    act(() => result.current.loadMore());
    unmount();
    expect(more.signal?.aborted).toBe(true);
  });

  it('uses German error fallbacks for initial load and loadMore failures', async () => {
    const initial = queueFetch<{ results: string[]; count: number }>();
    const { result } = renderHook(() => usePaginatedList<string>('/api/items', EVENTS, 2));
    await rejectFetch(initial, null);
    expect(result.current.error).toBe('Laden fehlgeschlagen');
    expect(result.current.isLoading).toBe(false);

    const second = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();
    await resolveFetch(second, { results: ['1', '2'], count: 4 });

    const more = queueFetch<{ results: string[]; count: number }>();
    act(() => result.current.loadMore());
    await rejectFetch(more, null);
    expect(result.current.error).toBe('Weitere Einträge konnten nicht geladen werden');
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('aborts stale initial fetch on refresh and keeps newest results', async () => {
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result } = renderHook(() => usePaginatedList<string>('/api/items', EVENTS, 2));

    const second = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();
    expect(first.signal?.aborted).toBe(true);

    await resolveFetch(second, { results: ['fresh'], count: 1 });
    await resolveFetch(first, { results: ['stale'], count: 1 });
    expect(result.current.items).toEqual(['fresh']);
    expect(result.current.totalCount).toBe(1);
  });
});

describe('usePagedList', () => {
  it('returns to the last remaining page when deletion empties the current page', async () => {
    const request = queueFetch();
    const change = vi.fn();
    renderHook(() => usePagedList('/api/bins', EVENTS, 2, 20, change));
    await resolveFetch(request, { results: [], count: 20 });
    expect(change).toHaveBeenCalledWith(1);
  });

  beforeEach(resetMock);

  it('aborts stale page fetches and ignores out-of-order responses', async () => {
    const onPageChange = vi.fn();
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender, unmount } = renderHook(
      ({ page }) => usePagedList<string>('/api/items', EVENTS, page, 2, onPageChange),
      { initialProps: { page: 1 } },
    );

    const second = queueFetch<{ results: string[]; count: number }>();
    rerender({ page: 2 });
    expect(first.signal?.aborted).toBe(true);

    await resolveFetch(second, { results: ['p2'], count: 4 });
    await resolveFetch(first, { results: ['p1-stale'], count: 4 });
    expect(result.current.items).toEqual(['p2']);
    expect(result.current.page).toBe(2);
    expect(result.current.isLoading).toBe(false);

    const third = queueFetch<{ results: string[]; count: number }>();
    await dispatchRefresh();
    unmount();
    expect(third.signal?.aborted).toBe(true);
  });

  it('uses a German error fallback and clears stale error on path change', async () => {
    const onPageChange = vi.fn();
    const first = queueFetch<{ results: string[]; count: number }>();
    const { result, rerender } = renderHook(
      ({ path }) => usePagedList<string>(path, EVENTS, 1, 2, onPageChange),
      { initialProps: { path: '/api/items?q=a' } },
    );

    await rejectFetch(first, null);
    expect(result.current.error).toBe('Laden fehlgeschlagen');
    expect(result.current.items).toEqual([]);

    const second = queueFetch<{ results: string[]; count: number }>();
    rerender({ path: '/api/items?q=b' });
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await resolveFetch(second, { results: ['b'], count: 1 });
    expect(result.current.items).toEqual(['b']);
  });

  it('returns empty state for null path', () => {
    const { result } = renderHook(() => usePagedList<string>(null, EVENTS, 1, 2, vi.fn()));
    expect(result.current.items).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
