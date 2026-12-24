import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSettings } from '@/types';

const { isRecordingSupportedMock } = vi.hoisted(() => ({
  isRecordingSupportedMock: vi.fn(() => true),
}));

vi.mock('@/lib/audioRecorder', () => ({
  isRecordingSupported: isRecordingSupportedMock,
}));

vi.mock('../useQuickAdd', () => ({
  useQuickAdd: () => ({}),
}));

vi.mock('@/lib/useDictation', () => ({
  useDictation: () => ({}),
}));

import { useItemEntry } from '../useItemEntry';

function makeSettings(overrides: Partial<AiSettings> = {}): AiSettings {
  return {
    id: 's1',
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
    ...overrides,
  };
}

function renderEntry(aiSettings: AiSettings | null, aiReady = true) {
  return renderHook(() =>
    useItemEntry({
      binName: 'Test bin',
      existingItems: [],
      locationId: 'loc-1',
      aiReady,
      aiSettings,
      onAdd: vi.fn(),
      onNavigateAiSetup: vi.fn(),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  isRecordingSupportedMock.mockReturnValue(true);
});

describe('useItemEntry transcription gating', () => {
  it('allows dictation for OpenAI default', () => {
    const { result } = renderEntry(makeSettings());
    expect(result.current.canTranscribe).toBe(true);
  });

  it('hides dictation when a quickText override switches to OpenCode Go', () => {
    const settings = makeSettings({
      provider: 'openai',
      taskOverrides: {
        quickText: { provider: 'opencode-go', model: null, endpointUrl: null, source: 'user' },
      },
    });
    const { result } = renderEntry(settings);
    expect(result.current.canTranscribe).toBe(false);
  });

  it('shows dictation when an OpenCode Go default overrides quickText to OpenAI', () => {
    const settings = makeSettings({
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
      taskOverrides: {
        quickText: { provider: 'openai', model: null, endpointUrl: null, source: 'user' },
      },
    });
    const { result } = renderEntry(settings);
    expect(result.current.canTranscribe).toBe(true);
  });

  it('respects env-locked overrides and non-transcribable default providers', () => {
    const envLocked = renderEntry(
      makeSettings({
        provider: 'openai',
        taskOverrides: {
          quickText: { provider: 'opencode-go', model: null, endpointUrl: null, source: 'env' },
        },
      }),
    );
    expect(envLocked.result.current.canTranscribe).toBe(false);

    const openCodeDefault = renderEntry(
      makeSettings({ provider: 'opencode-go', model: 'deepseek-v4.1-flash' }),
    );
    expect(openCodeDefault.result.current.canTranscribe).toBe(false);
  });

  it('requires ready settings and recording support', () => {
    const notReady = renderEntry(makeSettings(), false);
    expect(notReady.result.current.canTranscribe).toBe(false);

    const noSettings = renderEntry(null);
    expect(noSettings.result.current.canTranscribe).toBe(false);

    isRecordingSupportedMock.mockReturnValue(false);
    const unsupported = renderEntry(makeSettings());
    expect(unsupported.result.current.canTranscribe).toBe(false);
  });
});
