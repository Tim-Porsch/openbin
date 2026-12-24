import { query } from '../db.js';
import type { AiProviderConfig, AiProviderType } from './aiCaller.js';
import { type AiTaskGroup, getEnvAiConfig, getEnvGroupOverride } from './config.js';
import { decryptApiKey } from './crypto.js';
import { resolveOpenCodeGoSessionId } from './opencodeGo.js';

export type { AiTaskGroup } from './config.js';

/** Maps each AI route task key to its task group. */
export const TASK_GROUP_MAP: Record<string, AiTaskGroup> = {
  'analysis': 'vision',
  'analyze-image': 'vision',
  'command': 'quickText',
  'execute': 'quickText',
  'structure': 'quickText',
  'structure-text': 'quickText',
  'query': 'quickText',
  'reorganization': 'deepText',
  'tagSuggestion': 'deepText',
};

interface TaskOverrideRow {
  provider: string | null;
  api_key: string | null;
  model: string | null;
  endpoint_url: string | null;
}

interface SettingsRow {
  provider: string;
  api_key: string;
  model: string;
  endpoint_url: string | null;
}

interface ProviderSettingsRow {
  provider?: string;
  api_key: string | null;
  model: string | null;
  endpoint_url: string | null;
}

/**
 * Resolve the AI provider config for a specific task group.
 *
 * Provider precedence:
 * 1. Env group override provider
 * 2. DB task override provider
 * 3. Env default provider
 * 4. Caller-provided fallback config (usually the active user setting)
 * 5. Active DB user setting (queried only when no provider resolved above)
 *
 * Once the provider is resolved, each layer's remaining fields are only applied
 * when that layer's provider is unset or matches the resolved provider, so keys
 * and endpoints never leak across providers. If required fields are still
 * missing, the user's saved row for the resolved provider is queried directly.
 */
export async function resolveTaskConfig(
  userId: string,
  group: AiTaskGroup,
  fallbackConfig?: AiProviderConfig,
  sessionIdOverride?: unknown,
): Promise<AiProviderConfig> {
  // Layer 1: env group override
  const envGroup = getEnvGroupOverride(group);

  // Layer 2: DB task override
  const dbOverride = await query<TaskOverrideRow>(
    'SELECT provider, api_key, model, endpoint_url FROM user_ai_task_overrides WHERE user_id = $1 AND task_group = $2',
    [userId, group],
  );
  const dbRow = dbOverride.rows[0] ?? null;

  // Layer 3: env default
  const envDefault = getEnvAiConfig();

  // Layer 4: caller-provided fallback (typically the active user setting)
  const fallback = fallbackConfig ?? null;

  let provider: AiProviderType | null =
    envGroup.provider ??
    (dbRow?.provider as AiProviderType | null | undefined) ??
    envDefault?.provider ??
    fallback?.provider ??
    null;

  // Layer 5: active DB user default — queried only when nothing else resolved a provider.
  let activeDefaultRow: SettingsRow | null = null;
  if (!provider) {
    const dbDefaultResult = await query<SettingsRow>(
      'SELECT provider, api_key, model, endpoint_url FROM user_ai_settings WHERE user_id = $1 AND is_active = TRUE',
      [userId],
    );
    activeDefaultRow = dbDefaultResult.rows[0] ?? null;
    if (activeDefaultRow) provider = activeDefaultRow.provider as AiProviderType;
  }

  const resolvedProvider = provider;
  // An env-group model-only override may only cascade with the server-wide env
  // default provider. Never apply env-group secrets/endpoints to a provider
  // that came from a user DB override/fallback.
  const envGroupApplies =
    envGroup.provider === resolvedProvider ||
    (envGroup.provider == null && envDefault?.provider === resolvedProvider);
  const dbRowApplies = !!dbRow && (dbRow.provider == null || dbRow.provider === resolvedProvider);
  const envDefaultApplies = !!envDefault && envDefault.provider === resolvedProvider;
  const fallbackApplies = !!fallback && fallback.provider === resolvedProvider;
  const activeRowApplies = !!activeDefaultRow && activeDefaultRow.provider === resolvedProvider;

  let apiKey =
    (envGroupApplies ? envGroup.apiKey : null) ??
    (dbRowApplies && dbRow?.api_key ? decryptApiKey(dbRow.api_key) : null) ??
    (envDefaultApplies ? envDefault?.apiKey : null) ??
    (fallbackApplies ? fallback?.apiKey : null) ??
    (activeRowApplies && activeDefaultRow?.api_key ? decryptApiKey(activeDefaultRow.api_key) : null) ??
    null;

  let model =
    (envGroupApplies ? envGroup.model : null) ??
    (dbRowApplies ? dbRow?.model : null) ??
    (envDefaultApplies ? envDefault?.model : null) ??
    (fallbackApplies ? fallback?.model : null) ??
    (activeRowApplies ? activeDefaultRow?.model : null) ??
    null;

  let endpointUrl =
    (envGroupApplies ? envGroup.endpointUrl : null) ??
    (dbRowApplies ? dbRow?.endpoint_url : null) ??
    (envDefaultApplies ? envDefault?.endpointUrl : null) ??
    (fallbackApplies ? fallback?.endpointUrl : null) ??
    (activeRowApplies ? activeDefaultRow?.endpoint_url : null) ??
    null;

  const requiresEndpoint = resolvedProvider === 'openai-compatible';
  const missingRequired = !resolvedProvider || !apiKey || !model || (requiresEndpoint && !endpointUrl);

  if (missingRequired && resolvedProvider && !activeDefaultRow) {
    const providerResult = await query<ProviderSettingsRow>(
      'SELECT api_key, model, endpoint_url FROM user_ai_settings WHERE user_id = $1 AND provider = $2',
      [userId, resolvedProvider],
    );
    const row = providerResult.rows[0];
    if (row) {
      if (!apiKey && row.api_key) apiKey = decryptApiKey(row.api_key);
      if (!model && row.model) model = row.model;
      if (!endpointUrl && row.endpoint_url) endpointUrl = row.endpoint_url;
    }
  }

  if (resolvedProvider === 'opencode-go') {
    endpointUrl = null;
  }

  if (
    !resolvedProvider ||
    !apiKey ||
    !model ||
    (resolvedProvider === 'openai-compatible' && !endpointUrl)
  ) {
    const { NoAiSettingsError } = await import('./aiSettings.js');
    throw new NoAiSettingsError();
  }

  const resolved: AiProviderConfig = {
    provider: resolvedProvider,
    apiKey,
    model,
    endpointUrl: endpointUrl ?? null,
  };
  if (resolved.provider === 'opencode-go') {
    resolved.sessionId = resolveOpenCodeGoSessionId(sessionIdOverride, userId);
  }
  return resolved;
}
