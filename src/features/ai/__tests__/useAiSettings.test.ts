import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { apiFetch: vi.fn(), ApiError };
});

vi.mock('@/lib/auth', () => ({
  useAuth: vi.fn(() => ({
    token: 'test-token',
  })),
}));

vi.mock('@/lib/usePlan', () => ({
  usePlan: vi.fn(() => ({
    isGated: () => false,
    isSelfHosted: false,
    isLoading: false,
  })),
}));

import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AiSettings } from '@/types';
import {
  deleteAiSettings,
  mergeSavedAiSettings,
  saveAiSettings,
  testAiConnection,
  useAiSettings,
} from '../useAiSettings';

const mockApiFetch = vi.mocked(apiFetch);
const mockUseAuth = vi.mocked(useAuth);

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({
    token: 'test-token',
  } as ReturnType<typeof useAuth>);
});

describe('useAiSettings', () => {
  it('fetches settings when token is present', async () => {
    const settings = {
      id: 'ai-1',
      provider: 'openai' as const,
      apiKey: 'sk-test',
      model: 'gpt-4',
      endpointUrl: null,
      customPrompt: null,
      commandPrompt: null,
      queryPrompt: null,
      structurePrompt: null,
      providerConfigs: {
        openai: { apiKey: 'sk-test', model: 'gpt-4', endpointUrl: null },
      },
    };
    mockApiFetch.mockResolvedValue(settings);

    const { result } = renderHook(() => useAiSettings());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.settings).toEqual(settings);
    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/settings');
  });

  it('returns null settings when no token', async () => {
    mockUseAuth.mockReturnValue({ token: null } as ReturnType<typeof useAuth>);

    const { result } = renderHook(() => useAiSettings());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.settings).toBeNull();
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it('handles 404 error by keeping settings null', async () => {
    // Import ApiError from the mocked module
    const { ApiError } = await import('@/lib/api');
    mockApiFetch.mockRejectedValue(new ApiError(404, 'Not found'));

    const { result } = renderHook(() => useAiSettings());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.settings).toBeNull();
  });
});

describe('saveAiSettings', () => {
  it('PUTs with provider, apiKey, model, and endpointUrl', async () => {
    const opts = { provider: 'openai' as const, apiKey: 'sk-test', model: 'gpt-4', endpointUrl: 'https://custom.api' };
    const saved = { id: 'ai-1', ...opts };
    mockApiFetch.mockResolvedValue(saved);

    const result = await saveAiSettings(opts);

    expect(result).toEqual(saved);
    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/settings', {
      method: 'PUT',
      body: opts,
    });
  });
});

describe('deleteAiSettings', () => {
  it('calls DELETE endpoint', async () => {
    mockApiFetch.mockResolvedValue(undefined);

    await deleteAiSettings();

    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/settings', { method: 'DELETE' });
  });
});

describe('testAiConnection', () => {
  it('POSTs with settings object', async () => {
    const opts = { provider: 'anthropic' as const, apiKey: 'sk-ant', model: 'claude-3', endpointUrl: undefined };
    mockApiFetch.mockResolvedValue(undefined);

    await testAiConnection(opts);

    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/test', {
      method: 'POST',
      body: opts,
    });
  });
});

describe('mergeSavedAiSettings', () => {
  const previous: AiSettings = {
    id: 'ai-1',
    provider: 'openai',
    apiKey: 'sk-test',
    model: 'gpt-4',
    endpointUrl: null,
    customPrompt: null,
    commandPrompt: null,
    queryPrompt: null,
    structurePrompt: null,
    reorganizationPrompt: null,
    tagSuggestionPrompt: null,
    temperature: null,
    maxTokens: null,
    topP: null,
    requestTimeout: null,
    providerConfigs: {
      openai: { apiKey: 'sk-test', model: 'gpt-4', endpointUrl: null },
    },
    taskOverrides: {
      quickText: { provider: 'opencode-go', model: null, endpointUrl: null, source: 'user' },
    },
    taskOverridesEnvLocked: ['vision'],
  };

  const savedWithoutRouting: AiSettings = {
    id: 'ai-1',
    provider: 'openai',
    apiKey: 'sk-test',
    model: 'gpt-5-mini',
    endpointUrl: null,
    customPrompt: null,
    commandPrompt: null,
    queryPrompt: null,
    structurePrompt: null,
    reorganizationPrompt: null,
    tagSuggestionPrompt: null,
    temperature: null,
    maxTokens: null,
    topP: null,
    requestTimeout: null,
    providerConfigs: {
      openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
    },
  };

  it('preserves task overrides and env locks when a save response omits them', () => {
    const merged = mergeSavedAiSettings(previous, savedWithoutRouting);

    expect(merged.model).toBe('gpt-5-mini');
    expect(merged.taskOverrides).toEqual(previous.taskOverrides);
    expect(merged.taskOverridesEnvLocked).toEqual(['vision']);
  });

  it('uses task routing from the save response when present', () => {
    const saved: AiSettings = {
      ...savedWithoutRouting,
      taskOverrides: {},
      taskOverridesEnvLocked: [],
    };

    const merged = mergeSavedAiSettings(previous, saved);

    expect(merged.taskOverrides).toEqual({});
    expect(merged.taskOverridesEnvLocked).toEqual([]);
  });

  it('handles a previous null settings value', () => {
    const merged = mergeSavedAiSettings(null, savedWithoutRouting);

    expect(merged).toEqual(savedWithoutRouting);
  });
});
