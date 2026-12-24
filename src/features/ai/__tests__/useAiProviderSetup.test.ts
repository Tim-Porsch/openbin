import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('../useAiSettings', () => ({
  saveAiSettings: vi.fn(),
  testAiConnection: vi.fn(),
}));

import { useAiProviderSetup } from '../useAiProviderSetup';

const providerConfigs = {
  openai: { apiKey: 'sk-test', model: 'gpt-5-mini', endpointUrl: null },
  'openai-compatible': {
    apiKey: '',
    model: 'llava',
    endpointUrl: 'http://saved:11434/v1',
  },
};

describe('useAiProviderSetup provider changes', () => {
  it('clears endpoint URL when switching away from openai-compatible', () => {
    const { result } = renderHook(() => useAiProviderSetup({ providerConfigs }));

    act(() => result.current.handleProviderChange('openai-compatible'));
    expect(result.current.endpointUrl).toBe('http://saved:11434/v1');
    expect(result.current.model).toBe('llava');

    act(() => result.current.handleProviderChange('openai'));
    expect(result.current.endpointUrl).toBe('');
    expect(result.current.model).toBe('gpt-5-mini');
    expect(result.current.apiKey).toBe('sk-test');
  });

  it('clears a typed endpoint when switching to an unconfigured provider', () => {
    const { result } = renderHook(() => useAiProviderSetup());

    act(() => {
      result.current.setEndpointUrl('http://typed:11434/v1');
      result.current.setModel('custom-model');
    });

    act(() => result.current.handleProviderChange('openai-compatible'));

    expect(result.current.endpointUrl).toBe('');
    expect(result.current.model).toBe('');
    expect(result.current.apiKey).toBe('');
  });
});
