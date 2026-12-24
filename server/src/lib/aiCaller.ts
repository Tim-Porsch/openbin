import { generateText } from 'ai';
import { mapSdkError } from './aiErrors.js';
import { resolvePinnedFetch } from './aiSsrf.js';
import { waitForOpenCodeGoCatalog } from './opencodeGo.js';
import { createSdkModel } from './sdkProviderFactory.js';

export type AiProviderType = 'openai' | 'anthropic' | 'gemini' | 'openai-compatible' | 'opencode-go';

export interface AiProviderConfig {
  provider: AiProviderType;
  apiKey: string;
  model: string;
  endpointUrl: string | null;
  /** Stable per-user session id for providers that require session headers (OpenCode Go). */
  sessionId?: string;
}

export async function testProviderConnection(config: AiProviderConfig, isDemoUser = false): Promise<void> {
  if (config.provider === 'opencode-go') {
    await waitForOpenCodeGoCatalog();
  }
  const pinnedFetch =
    config.provider === 'opencode-go' ? undefined : await resolvePinnedFetch(config.endpointUrl, isDemoUser);
  const effectiveConfig =
    config.provider === 'opencode-go' ? { ...config, endpointUrl: null } : config;
  const model = createSdkModel(effectiveConfig, pinnedFetch);
  try {
    await generateText({
      model,
      messages: [{ role: 'user' as const, content: 'Reply with OK' }],
      maxOutputTokens: 16,
    });
  } catch (err) {
    throw mapSdkError(err);
  }
}
