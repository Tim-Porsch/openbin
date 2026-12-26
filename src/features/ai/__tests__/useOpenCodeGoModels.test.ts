import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenCodeGoModel } from '@/types';

vi.mock('@/lib/api', () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from '@/lib/api';
import { formatContextLimit, getOpenCodeGoModelBadges } from '../openCodeGoModels';
import {
  formatOpenCodeGoModelLabel,
  resetOpenCodeGoModelsCacheForTests,
  useOpenCodeGoModels,
} from '../useOpenCodeGoModels';

const mockApiFetch = vi.mocked(apiFetch);

const flash: OpenCodeGoModel = {
  id: 'deepseek-v4.1-flash',
  name: 'DeepSeek V4.1 Flash',
  description: 'Fast general-purpose model',
  vision: true,
  tools: true,
  structuredOutput: true,
  contextLimit: 128000,
  outputLimit: 8192,
  inputPrice: null,
  outputPrice: null,
  free: false,
  temperature: true,
  topP: true,
};

const coder: OpenCodeGoModel = {
  id: 'qwen3-coder-plus',
  name: 'Qwen3 Coder Plus',
  description: 'Code specialist',
  vision: false,
  tools: true,
  structuredOutput: true,
  contextLimit: 262144,
  outputLimit: 16384,
  inputPrice: null,
  outputPrice: null,
  free: true,
  temperature: true,
  topP: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  resetOpenCodeGoModelsCacheForTests();
});

describe('useOpenCodeGoModels', () => {
  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useOpenCodeGoModels(false));

    expect(mockApiFetch).not.toHaveBeenCalled();
    expect(result.current.models).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('fetches models when enabled', async () => {
    mockApiFetch.mockResolvedValue({ models: [flash, coder] });

    const { result } = renderHook(() => useOpenCodeGoModels(true));

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.models).toEqual([flash, coder]);
    expect(result.current.error).toBeNull();
    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/opencode-go/models');
    expect(mockApiFetch).toHaveBeenCalledTimes(1);
  });

  it('dedupes in-flight requests and serves cached models to later mounts', async () => {
    let resolveFetch!: (value: { models: OpenCodeGoModel[] }) => void;
    mockApiFetch.mockReturnValue(
      new Promise<{ models: OpenCodeGoModel[] }>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const first = renderHook(() => useOpenCodeGoModels(true));
    const second = renderHook(() => useOpenCodeGoModels(true));

    expect(mockApiFetch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFetch({ models: [flash] });
    });

    await waitFor(() => expect(first.result.current.models).toEqual([flash]));
    await waitFor(() => expect(second.result.current.models).toEqual([flash]));
    first.unmount();

    const third = renderHook(() => useOpenCodeGoModels(true));
    expect(third.result.current.models).toEqual([flash]);
    expect(third.result.current.isLoading).toBe(false);
    expect(mockApiFetch).toHaveBeenCalledTimes(1);
  });

  it('exposes an error and refetches on retry', async () => {
    mockApiFetch
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ models: [flash] });

    const { result } = renderHook(() => useOpenCodeGoModels(true));

    await waitFor(() => expect(result.current.error).toBe('network down'));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.models).toEqual([]);

    act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.models).toEqual([flash]));
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(mockApiFetch).toHaveBeenCalledTimes(2);
  });

  it('handles late responses after unmount without React warnings', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    let resolveFetch!: (value: { models: OpenCodeGoModel[] }) => void;
    mockApiFetch.mockReturnValue(
      new Promise<{ models: OpenCodeGoModel[] }>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const { unmount } = renderHook(() => useOpenCodeGoModels(true));
    unmount();

    await act(async () => {
      resolveFetch({ models: [flash] });
    });

    expect(mockApiFetch).toHaveBeenCalledTimes(1);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('broadcasts retry loading, success, and error state across hook instances', async () => {
    let rejectFetch!: (reason: Error) => void;
    mockApiFetch
      .mockReturnValueOnce(
        new Promise<{ models: OpenCodeGoModel[] }>((_, reject) => {
          rejectFetch = reject;
        }),
      )
      .mockResolvedValueOnce({ models: [flash] });

    const first = renderHook(() => useOpenCodeGoModels(true));
    const second = renderHook(() => useOpenCodeGoModels(true));

    expect(mockApiFetch).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectFetch(new Error('network down'));
    });

    await waitFor(() => expect(first.result.current.error).toBe('network down'));
    expect(second.result.current.error).toBe('network down');

    act(() => {
      first.result.current.retry();
    });

    expect(first.result.current.error).toBeNull();
    expect(second.result.current.error).toBeNull();
    expect(first.result.current.isLoading).toBe(true);
    expect(second.result.current.isLoading).toBe(true);

    await waitFor(() => expect(first.result.current.models).toEqual([flash]));
    expect(second.result.current.models).toEqual([flash]);
    expect(second.result.current.error).toBeNull();
    expect(second.result.current.isLoading).toBe(false);
    expect(mockApiFetch).toHaveBeenCalledTimes(2);
  });

  it('allows retrying an empty catalog instead of caching it forever', async () => {
    mockApiFetch
      .mockResolvedValueOnce({ models: [] })
      .mockResolvedValueOnce({ models: [flash] });

    const { result } = renderHook(() => useOpenCodeGoModels(true));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.models).toEqual([]);
    expect(result.current.loaded).toBe(true);

    act(() => {
      result.current.retry();
    });

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.models).toEqual([flash]));
    expect(result.current.error).toBeNull();
    expect(mockApiFetch).toHaveBeenCalledTimes(2);
  });

  it('refetches an empty catalog for a later mount and broadcasts the result', async () => {
    mockApiFetch
      .mockResolvedValueOnce({ models: [] })
      .mockResolvedValueOnce({ models: [flash] });

    const first = renderHook(() => useOpenCodeGoModels(true));
    await waitFor(() => expect(first.result.current.loaded).toBe(true));
    expect(first.result.current.models).toEqual([]);

    const second = renderHook(() => useOpenCodeGoModels(true));

    expect(mockApiFetch).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(second.result.current.models).toEqual([flash]));
    expect(first.result.current.models).toEqual([flash]);
  });
});

describe('OpenCode Go model helpers', () => {
  it('formats name and id labels', () => {
    expect(formatOpenCodeGoModelLabel(flash)).toBe('DeepSeek V4.1 Flash (deepseek-v4.1-flash)');
    expect(formatOpenCodeGoModelLabel({ id: 'same-id', name: 'same-id' })).toBe('same-id');
  });

  it('builds capability badges', () => {
    expect(getOpenCodeGoModelBadges(flash).map((b) => b.label)).toEqual(['Bilderkennung', 'Werkzeuge']);
    expect(getOpenCodeGoModelBadges(coder).map((b) => b.label)).toEqual([
      'Keine Bilderkennung',
      'Werkzeuge',
      'Kostenlos',
    ]);
  });

  it('formats context limits with trimmed decimals', () => {
    expect(formatContextLimit(1_000_000)).toBe('1M');
    expect(formatContextLimit(1_048_576)).toBe('1.05M');
    expect(formatContextLimit(1_500_000)).toBe('1.5M');
    expect(formatContextLimit(128_000)).toBe('128K');
    expect(formatContextLimit(262_144)).toBe('262.1K');
    expect(formatContextLimit(999)).toBe('999');
  });
});
