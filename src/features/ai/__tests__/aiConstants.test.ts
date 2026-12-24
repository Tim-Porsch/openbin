import { describe, expect, it } from 'vitest';
import type { AiProvider, AiTaskOverride } from '@/types';
import {
  getEffectiveAiProvider,
  providerSupportsTranscription,
  settingsSupportsTranscription,
} from '../aiConstants';

function override(
  provider: AiProvider | null,
  source: 'env' | 'user' = 'user',
): AiTaskOverride {
  return { provider, model: null, endpointUrl: null, source };
}

describe('provider transcription support', () => {
  it('excludes Anthropic and OpenCode Go', () => {
    expect(providerSupportsTranscription('anthropic')).toBe(false);
    expect(providerSupportsTranscription('opencode-go')).toBe(false);
    expect(providerSupportsTranscription('openai')).toBe(true);
    expect(providerSupportsTranscription('gemini')).toBe(true);
    expect(providerSupportsTranscription('openai-compatible')).toBe(true);
  });

  it('derives the effective provider from the quickText override', () => {
    expect(getEffectiveAiProvider(null, 'quickText')).toBeNull();
    expect(
      getEffectiveAiProvider({ provider: 'openai', taskOverrides: {} }, 'quickText'),
    ).toBe('openai');
    expect(
      getEffectiveAiProvider(
        {
          provider: 'openai',
          taskOverrides: { quickText: override('opencode-go') },
        },
        'quickText',
      ),
    ).toBe('opencode-go');
    expect(
      getEffectiveAiProvider(
        {
          provider: 'openai',
          taskOverrides: {
            quickText: { provider: null, model: 'gpt-5', endpointUrl: null, source: 'user' },
          },
        },
        'quickText',
      ),
    ).toBe('openai');
    expect(
      getEffectiveAiProvider(
        { provider: 'openai', taskOverrides: { vision: override('opencode-go') } },
        'quickText',
      ),
    ).toBe('openai');
  });

  it('gates transcription on the effective quickText provider', () => {
    expect(settingsSupportsTranscription(null)).toBe(false);
    expect(
      settingsSupportsTranscription({ provider: 'openai', taskOverrides: {} }),
    ).toBe(true);
    expect(
      settingsSupportsTranscription({
        provider: 'openai',
        taskOverrides: { quickText: override('opencode-go') },
      }),
    ).toBe(false);
    expect(
      settingsSupportsTranscription({ provider: 'opencode-go', taskOverrides: {} }),
    ).toBe(false);
    expect(
      settingsSupportsTranscription({
        provider: 'opencode-go',
        taskOverrides: { quickText: override('openai') },
      }),
    ).toBe(true);
    expect(
      settingsSupportsTranscription({
        provider: 'opencode-go',
        taskOverrides: { quickText: override('openai', 'env') },
      }),
    ).toBe(true);
    expect(
      settingsSupportsTranscription({
        provider: 'openai',
        taskOverrides: { quickText: override('opencode-go', 'env') },
      }),
    ).toBe(false);
    expect(
      settingsSupportsTranscription({
        provider: 'openai',
        taskOverrides: {
          quickText: { provider: null, model: 'gpt-5', endpointUrl: null, source: 'user' },
        },
      }),
    ).toBe(true);
  });
});
