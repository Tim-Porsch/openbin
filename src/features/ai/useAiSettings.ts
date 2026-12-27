import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePlan } from '@/lib/usePlan';
import type { AiProvider, AiSettings, AiTaskGroup } from '@/types';

export function useAiSettings() {
  const { token } = useAuth();
  const { isGated, isSelfHosted, isLoading: planLoading } = usePlan();
  const aiGated = !isSelfHosted && isGated('ai');
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    function handleChange() {
      setRefreshKey((k) => k + 1);
    }
    window.addEventListener('ai-settings-changed', handleChange);
    return () => window.removeEventListener('ai-settings-changed', handleChange);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey triggers a refetch
  useEffect(() => {
    setLoadFailed(false);
    if (!token) {
      setSettings(null);
      setIsLoading(false);
      return;
    }

    if (planLoading) return;

    if (aiGated) {
      setSettings(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    apiFetch<AiSettings | null>('/api/ai/settings')
      .then((data) => {
        if (!cancelled) setSettings(data);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true);
          setSettings(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [token, planLoading, aiGated, refreshKey]);

  return { settings, isLoading, setSettings, loadFailed, retry: () => setRefreshKey(k => k + 1) };
}

export function notifyAiSettingsChanged() {
  window.dispatchEvent(new Event('ai-settings-changed'));
}

export async function saveAiSettings(opts: {
  provider: AiProvider;
  apiKey: string;
  model: string;
  endpointUrl?: string;
  customPrompt?: string | null;
  commandPrompt?: string | null;
  queryPrompt?: string | null;
  structurePrompt?: string | null;
  reorganizationPrompt?: string | null;
  tagSuggestionPrompt?: string | null;
  temperature?: number | null;
  maxTokens?: number | null;
  topP?: number | null;
  requestTimeout?: number | null;
}): Promise<AiSettings> {
  const result = await apiFetch<AiSettings>('/api/ai/settings', {
    method: 'PUT',
    body: opts,
  });
  notifyAiSettingsChanged();
  return result;
}

export async function deleteAiSettings(): Promise<void> {
  await apiFetch('/api/ai/settings', { method: 'DELETE' });
  notifyAiSettingsChanged();
}

/**
 * Merge a PUT/GET settings payload into the previous settings, preserving task
 * routing metadata when a partial response omits it.
 */
export function mergeSavedAiSettings(
  previous: AiSettings | null,
  saved: AiSettings,
): AiSettings {
  const merged: AiSettings = { ...saved };
  if (merged.taskOverrides == null && previous?.taskOverrides !== undefined) {
    merged.taskOverrides = previous.taskOverrides;
  }
  if (merged.taskOverridesEnvLocked == null && previous?.taskOverridesEnvLocked !== undefined) {
    merged.taskOverridesEnvLocked = previous.taskOverridesEnvLocked;
  }
  return merged;
}

export async function testAiConnection(opts: {
  provider: AiProvider;
  apiKey: string;
  model: string;
  endpointUrl?: string;
}): Promise<void> {
  await apiFetch('/api/ai/test', {
    method: 'POST',
    body: opts,
  });
}

export async function saveTaskOverride(
  taskGroup: AiTaskGroup,
  override: { provider?: string | null; model?: string | null; endpointUrl?: string | null },
): Promise<void> {
  await apiFetch(`/api/ai/task-overrides/${taskGroup}`, {
    method: 'PUT',
    body: override,
  });
  notifyAiSettingsChanged();
}

export async function deleteTaskOverride(taskGroup: AiTaskGroup): Promise<void> {
  await apiFetch(`/api/ai/task-overrides/${taskGroup}`, { method: 'DELETE' });
  notifyAiSettingsChanged();
}
