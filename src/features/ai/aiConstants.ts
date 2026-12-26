import type { AiProvider, AiSettings, AiTaskGroup } from '@/types';

export const MAX_AI_PHOTOS = 5;

/**
 * Lock-confirmation hold during the AI analyze → review handoff. CSS animations
 * finish at ~240ms, leaving the brackets converged and "LOCKED" readout visible;
 * the remainder is held stillness so the brain registers the lock as a discrete
 * event before the photo collapse and form fade-in start.
 */
export const LOCK_BEAT_MS = 600;

export const AI_PROVIDERS: { key: AiProvider; label: string }[] = [
  { key: 'openai', label: 'OpenAI' },
  { key: 'anthropic', label: 'Anthropic' },
  { key: 'gemini', label: 'Gemini' },
  { key: 'opencode-go', label: 'OpenCode Go' },
  { key: 'openai-compatible', label: 'Selbst gehostet' },
];

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-5-mini',
  anthropic: 'claude-sonnet-4-6',
  gemini: 'gemini-3-flash-preview',
  'opencode-go': 'deepseek-v4.1-flash',
  'openai-compatible': '',
};

export const MODEL_HINTS: Record<AiProvider, string> = {
  openai: 'z. B. gpt-5-mini, gpt-5',
  anthropic: 'z. B. claude-sonnet-4-6, claude-haiku-4-5-20251001',
  gemini: 'z. B. gemini-3-flash-preview, gemini-2.5-pro',
  'opencode-go': 'z. B. deepseek-v4.1-flash',
  'openai-compatible': 'z. B. llava, llama3.2-vision',
};

export const KEY_PLACEHOLDERS: Record<AiProvider, string> = {
  openai: 'sk-...',
  anthropic: 'sk-ant-...',
  gemini: 'AIza...',
  'opencode-go': 'oc_sk_...',
  'openai-compatible': 'API-Schlüssel (falls nötig)',
};

export const OPENCODE_GO_CONSOLE_URL = 'https://opencode.ai/console';

/** Providers whose API supports audio transcription via OpenBin's built-in transcribe endpoint. */
export function providerSupportsTranscription(provider: AiProvider): boolean {
  return provider !== 'anthropic' && provider !== 'opencode-go';
}

/**
 * Resolve the effective provider for a task group. Task overrides (including
 * env-locked overrides, which the API returns in `taskOverrides`) take
 * precedence over the default provider.
 */
export function getEffectiveAiProvider(
  settings: Pick<AiSettings, 'provider' | 'taskOverrides'> | null | undefined,
  group: AiTaskGroup,
): AiProvider | null {
  if (!settings) return null;
  return settings.taskOverrides?.[group]?.provider ?? settings.provider;
}

/** Whether the effective Quick Text provider supports audio transcription. */
export function settingsSupportsTranscription(
  settings: Pick<AiSettings, 'provider' | 'taskOverrides'> | null | undefined,
): boolean {
  const provider = getEffectiveAiProvider(settings, 'quickText');
  return provider ? providerSupportsTranscription(provider) : false;
}

export const TASK_GROUP_META: { key: AiTaskGroup; label: string; description: string }[] = [
  { key: 'vision', label: 'Bilderkennung', description: 'Foto-Scan' },
  { key: 'quickText', label: 'Schneller Text', description: 'Befehle, Abfragen, Textextraktion' },
  { key: 'deepText', label: 'Komplexer Text', description: 'Neu organisieren, Tag-Vorschläge' },
];
