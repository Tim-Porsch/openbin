import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import type { OpenCodeGoModel } from '@/types';

export { formatOpenCodeGoModelLabel } from './openCodeGoModels';

interface OpenCodeGoModelsState {
  models: OpenCodeGoModel[];
  isLoading: boolean;
  error: string | null;
  loaded: boolean;
}

const INITIAL_STATE: OpenCodeGoModelsState = {
  models: [],
  isLoading: false,
  error: null,
  loaded: false,
};

let state: OpenCodeGoModelsState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;
let storeGeneration = 0;

function emit(): void {
  for (const listener of Array.from(listeners)) listener();
}

function setState(next: Partial<OpenCodeGoModelsState>): void {
  state = { ...state, ...next };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): OpenCodeGoModelsState {
  return state;
}

/** Clear the module-level cache between tests. */
export function resetOpenCodeGoModelsCacheForTests(): void {
  storeGeneration += 1;
  inFlight = null;
  state = { ...INITIAL_STATE };
  listeners.clear();
}

function loadModels(force: boolean): void {
  // A successful non-empty catalog is a permanent hit for normal mounts; an
  // empty catalog is still refreshable so transient empty responses recover.
  if (!force && state.loaded && state.models.length > 0 && !state.error) return;
  if (!force && inFlight) return;

  const generation = ++storeGeneration;
  setState({ isLoading: true, error: null });
  inFlight = apiFetch<{ models: OpenCodeGoModel[] }>('/api/ai/opencode-go/models')
    .then((data) => {
      if (generation !== storeGeneration) return;
      const models = Array.isArray(data?.models) ? data.models : [];
      setState({
        models,
        isLoading: false,
        error: null,
        loaded: true,
      });
    })
    .catch((err) => {
      if (generation !== storeGeneration) return;
      setState({
        isLoading: false,
        error: getErrorMessage(err, 'OpenCode-Go-Modelle konnten nicht geladen werden'),
      });
    })
    .finally(() => {
      if (generation === storeGeneration) inFlight = null;
    });
}

export interface UseOpenCodeGoModelsResult {
  models: OpenCodeGoModel[];
  isLoading: boolean;
  error: string | null;
  loaded: boolean;
  retry: () => void;
}

/**
 * Load the OpenCode Go model catalog from a shared module-level reactive
 * store. All hook consumers see the same loading/error/models state, and
 * retries broadcast to every consumer.
 */
export function useOpenCodeGoModels(enabled: boolean): UseOpenCodeGoModelsResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!enabled) return;
    loadModels(false);
  }, [enabled]);

  const retry = useCallback(() => {
    if (!enabled) return;
    loadModels(true);
  }, [enabled]);

  return {
    models: enabled ? snapshot.models : [],
    isLoading: enabled && snapshot.isLoading,
    error: enabled ? snapshot.error : null,
    loaded: enabled && snapshot.loaded,
    retry,
  };
}
