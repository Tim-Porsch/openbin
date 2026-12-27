import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { EventName } from '@/lib/eventBus';
import { notify, useRefreshOn } from '@/lib/eventBus';
import { getErrorMessage } from '@/lib/utils';
import type { ListResponse } from '@/types';

/**
 * Consolidated list-fetching hooks.
 *
 * Three modes sharing the same cancellation pattern:
 *  - `useListData`     — simple list, transform optional
 *  - `usePaginatedList`— offset-based, loadMore appends
 *  - `usePagedList`    — page-based, each page replaces items
 *
 * All three: watch `@/lib/eventBus` events, skip on null path,
 * abort stale HTTP requests via AbortController,
 * expose `error`+`isLoading`.
 */

const LOAD_ERROR_FALLBACK = 'Laden fehlgeschlagen';
const LOAD_MORE_ERROR_FALLBACK = 'Weitere Einträge konnten nicht geladen werden';

/** Append `limit`/`offset` to a path, respecting existing query string. */
function withRange(path: string, limit: number, offset: number): string {
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}limit=${limit}&offset=${offset}`;
}

// ---------------------------------------------------------------------------
// useListData — simple list with optional transform
// ---------------------------------------------------------------------------

export interface ListDataResult<T> {
  data: T[];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

interface ListDataState<T> {
  path: string | null;
  data: T[];
  error: string | null;
  hasData: boolean;
  loading: boolean;
}

/**
 * Fetches a list from `path` and extracts `results`. Listens for refresh events.
 * Shows loading skeleton only on initial load or path changes, not background
 * refreshes of the same path.
 *
 * The result is bound to `path`: switching paths never exposes data from the
 * previous path, even on the first render before the effect runs.
 *
 * @param path  API path to fetch, or null to skip.
 * @param events  Event names that trigger a refetch.
 * @param transform  Optional transform applied to `response.results`.
 */
export function useListData<T, R = T>(
  path: string | null,
  events: EventName[],
  transform?: (results: R[]) => T[],
  fetchAll = false,
): ListDataResult<T> {
  const [state, setState] = useState<ListDataState<T>>({
    path: null,
    data: [],
    error: null,
    hasData: false,
    loading: false,
  });
  const refreshCounter = useRefreshOn(...events);

  useEffect(() => {
    if (!path) {
      setState({ path: null, data: [], error: null, hasData: false, loading: false });
      return;
    }

    setState((prev) => {
      if (prev.path === path && prev.hasData) {
        return prev;
      }
      return { path, data: [], error: null, hasData: false, loading: true };
    });

    const controller = new AbortController();

    apiFetch<ListResponse<R>>(path, { signal: controller.signal })
      .then(async (resp) => {
        if (!fetchAll) return resp;
        const results = [...resp.results];
        while (results.length < resp.count && !controller.signal.aborted) {
          const next = await apiFetch<ListResponse<R>>(withRange(path, 200, results.length), { signal: controller.signal });
          if (!next.results.length) break;
          results.push(...next.results);
        }
        return { ...resp, results };
      })
      .then((resp) => {
        if (controller.signal.aborted) return;
        setState({
          path,
          data: transform ? transform(resp.results) : (resp.results as unknown as T[]),
          error: null,
          hasData: true,
          loading: false,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState({
          path,
          data: [],
          error: getErrorMessage(err, LOAD_ERROR_FALLBACK),
          hasData: false,
          loading: false,
        });
      });

    return () => {
      controller.abort();
    };
  }, [path, refreshCounter, fetchAll]);

  const refresh = useCallback(() => {
    for (const e of events) notify(e);
  }, [events.join(',')]);

  const isActive = path !== null && state.path === path;

  return {
    data: isActive ? state.data : [],
    isLoading: path !== null && (!isActive || state.loading),
    error: isActive ? state.error : null,
    refresh,
  };
}

// ---------------------------------------------------------------------------
// usePaginatedList — offset-based, loadMore appends
// ---------------------------------------------------------------------------

export interface PaginatedListResult<T> {
  items: T[];
  totalCount: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  loadMore: () => void;
}

/**
 * Offset-based paginated fetching. Reset to offset 0 on mount, basePath
 * change, or event bus refresh. `loadMore()` appends the next page.
 */
export function usePaginatedList<T>(
  basePath: string | null,
  events: EventName[],
  pageSize = 40,
): PaginatedListResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offsetRef = useRef(0);
  const isRefreshingRef = useRef(false);
  const loadMoreControllerRef = useRef<AbortController | null>(null);
  const refreshCounter = useRefreshOn(...events);

  useEffect(() => {
    offsetRef.current = 0;
    isRefreshingRef.current = true;
    setIsLoadingMore(false);

    if (!basePath) {
      setItems([]);
      setTotalCount(0);
      setIsLoading(false);
      setError(null);
      isRefreshingRef.current = false;
      return;
    }

    setIsLoading(true);
    setError(null);

    const controller = new AbortController();

    apiFetch<ListResponse<T>>(withRange(basePath, pageSize, 0), { signal: controller.signal })
      .then((resp) => {
        if (controller.signal.aborted) return;
        setItems(resp.results);
        setTotalCount(resp.count);
        offsetRef.current = resp.results.length;
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setItems([]);
        setTotalCount(0);
        setError(getErrorMessage(err, LOAD_ERROR_FALLBACK));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        isRefreshingRef.current = false;
        setIsLoading(false);
      });

    return () => {
      controller.abort();
      loadMoreControllerRef.current?.abort();
      loadMoreControllerRef.current = null;
    };
  }, [basePath, pageSize, refreshCounter]);

  const hasMore = offsetRef.current < totalCount;

  const loadMore = useCallback(() => {
    if (!basePath || loadMoreControllerRef.current || !hasMore || isRefreshingRef.current) return;

    const currentOffset = offsetRef.current;
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    setError(null);
    setIsLoadingMore(true);

    apiFetch<ListResponse<T>>(withRange(basePath, pageSize, currentOffset), {
      signal: controller.signal,
    })
      .then((resp) => {
        if (controller.signal.aborted) return;
        setItems((prev) => [...prev, ...resp.results]);
        setTotalCount(resp.count);
        offsetRef.current = currentOffset + resp.results.length;
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(getErrorMessage(err, LOAD_MORE_ERROR_FALLBACK));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        loadMoreControllerRef.current = null;
        setIsLoadingMore(false);
      });
  }, [basePath, pageSize, hasMore]);

  return { items, totalCount, isLoading, isLoadingMore, hasMore, error, loadMore };
}

// ---------------------------------------------------------------------------
// usePagedList — page-based, each page replaces items
// ---------------------------------------------------------------------------

export interface PagedListResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;
  goToPage: (page: number) => void;
}

/**
 * Page-based fetching. Each page fetch replaces items (no accumulation).
 * Resets to page 1 when basePath changes (search/sort/filter).
 * Event bus refresh reloads current page.
 */
export function usePagedList<T>(
  basePath: string | null,
  events: EventName[],
  page: number,
  pageSize: number,
  onPageChange: (page: number) => void,
): PagedListResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refreshCounter = useRefreshOn(...events);

  const safePageSize = Math.max(1, pageSize);
  const changePage = useRef(onPageChange);
  changePage.current = onPageChange;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));

  useEffect(() => {
    if (!basePath) {
      setItems([]);
      setTotalCount(0);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    const offset = (page - 1) * safePageSize;
    const controller = new AbortController();

    apiFetch<ListResponse<T>>(withRange(basePath, safePageSize, offset), {
      signal: controller.signal,
    })
      .then((resp) => {
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(resp.count / safePageSize));
        if (page > last) changePage.current(last);
        setItems(resp.results);
        setTotalCount(resp.count);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setItems([]);
        setTotalCount(0);
        setError(getErrorMessage(err, LOAD_ERROR_FALLBACK));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [basePath, page, safePageSize, refreshCounter]);

  const goToPage = useCallback(
    (p: number) => {
      const clamped = Math.max(1, Math.min(p, totalPages));
      onPageChange(clamped);
    },
    [totalPages, onPageChange],
  );

  return { items, totalCount, page, totalPages, isLoading, error, goToPage };
}
