import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import type { AiProviderConfig } from './aiCaller.js';
import { AiAnalysisError } from './aiErrors.js';
import {
  getCachedOpenCodeGoModel,
  OPENCODE_GO_BASE_URL,
  OPENCODE_GO_USER_AGENT,
} from './opencodeGo.js';

const OPENCODE_GO_FALLBACK_SESSION_ID = 'ses_openbin_local';

/**
 * Strip unsupported sampling params for OpenCode Go models that reject them.
 * Temperature and top_p are handled independently based on cached capabilities.
 */
export function transformOpenCodeGoRequestBody(
  args: Record<string, any>,
  modelId: string,
): Record<string, any> {
  const model = getCachedOpenCodeGoModel(modelId);
  if (!model) return args;

  const dropTemperature = model.temperature === false;
  const dropTopP = model.topP === false;
  if (!dropTemperature && !dropTopP) return args;

  const next = { ...args };
  if (dropTemperature) delete next.temperature;
  if (dropTopP) delete next.top_p;
  return next;
}

/**
 * Create a Vercel AI SDK LanguageModel from a per-user AiProviderConfig.
 *
 * Called on every request — SDK provider factories are cheap config objects
 * (no connection pooling), so per-request instantiation is correct and safe.
 */
export function createSdkModel(config: AiProviderConfig, customFetch?: typeof globalThis.fetch): LanguageModel {
  switch (config.provider) {
    case 'openai': {
      const provider = createOpenAI({
        apiKey: config.apiKey,
        baseURL: config.endpointUrl ?? undefined,
        fetch: customFetch,
      });
      return provider(config.model);
    }
    case 'anthropic': {
      const provider = createAnthropic({
        apiKey: config.apiKey,
        baseURL: config.endpointUrl ?? undefined,
        fetch: customFetch,
      });
      return provider(config.model);
    }
    case 'gemini': {
      const provider = createGoogleGenerativeAI({
        apiKey: config.apiKey,
        baseURL: config.endpointUrl ?? undefined,
        fetch: customFetch,
      });
      return provider(config.model);
    }
    case 'openai-compatible': {
      if (!config.endpointUrl) {
        throw new AiAnalysisError('NETWORK_ERROR', 'endpointUrl is required for openai-compatible provider');
      }
      const provider = createOpenAICompatible({
        name: 'openai-compatible',
        baseURL: config.endpointUrl,
        apiKey: config.apiKey,
        fetch: customFetch,
      });
      return provider(config.model);
    }
    case 'opencode-go': {
      const provider = createOpenAICompatible({
        name: 'opencode-go',
        baseURL: OPENCODE_GO_BASE_URL,
        apiKey: config.apiKey,
        supportsStructuredOutputs: getCachedOpenCodeGoModel(config.model)?.structuredOutput === true,
        headers: {
          'x-opencode-session': config.sessionId ?? OPENCODE_GO_FALLBACK_SESSION_ID,
          'User-Agent': OPENCODE_GO_USER_AGENT,
        },
        fetch: customFetch,
        transformRequestBody: (args) => transformOpenCodeGoRequestBody(args, config.model),
      });
      return provider(config.model);
    }
    default:
      throw new AiAnalysisError('PROVIDER_ERROR', `Unknown provider: ${(config as AiProviderConfig).provider}`);
  }
}
