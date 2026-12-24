import crypto from 'node:crypto';
import { AiAnalysisError } from './aiErrors.js';
import { createLogger } from './logger.js';

const log = createLogger('ai');

export const OPENCODE_GO_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
export const OPENCODE_GO_MODELS_URL = 'https://opencode.ai/inference/go/v1/models';
export const OPENCODE_GO_DEFAULT_MODEL = 'deepseek-v4.1-flash';
// Static fallback UA; keep in sync with package version when convenient.
export const OPENCODE_GO_USER_AGENT = 'OpenBin/0.2.2';

export interface OpenCodeGoModel {
  id: string;
  name: string;
  description: string | null;
  vision: boolean;
  tools: boolean;
  structuredOutput: boolean;
  contextLimit: number | null;
  outputLimit: number | null;
  inputPrice: number | null;
  outputPrice: number | null;
  free: boolean;
  temperature: boolean | null;
  topP: boolean | null;
}

/** Small static catalog used when AI_MOCK is enabled (offline/mock mode). */
export const MOCK_OPENCODE_GO_MODELS: OpenCodeGoModel[] = [
  {
    id: OPENCODE_GO_DEFAULT_MODEL,
    name: 'DeepSeek V4.1 Flash',
    description: 'Mock catalog entry for offline/mock mode',
    vision: true,
    tools: true,
    structuredOutput: true,
    contextLimit: 1_000_000,
    outputLimit: 384_000,
    inputPrice: null,
    outputPrice: null,
    free: false,
    temperature: true,
    topP: true,
  },
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const FAILURE_BACKOFF_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;

interface CatalogCache {
  models: OpenCodeGoModel[];
  fetchedAt: number;
}

let cache: CatalogCache | null = null;
let inFlight: Promise<OpenCodeGoModel[]> | null = null;
let lastAttemptAt: number | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseModel(entry: unknown): OpenCodeGoModel | null {
  if (!isRecord(entry)) return null;
  if (entry.type !== 'chat') return null;
  if (typeof entry.id !== 'string' || entry.id.trim().length === 0) return null;

  const id = entry.id;
  const name = typeof entry.name === 'string' && entry.name.trim().length > 0 ? entry.name : id;
  const description = typeof entry.description === 'string' ? entry.description : null;

  const modalities = isRecord(entry.modalities) ? entry.modalities : null;
  const inputs = modalities && Array.isArray(modalities.input) ? modalities.input : [];
  const vision = inputs.some(
    (input) => typeof input === 'string' && input.toLowerCase().startsWith('image/'),
  );

  const capabilities = isRecord(entry.capabilities) ? entry.capabilities : null;
  const toolsCapability = capabilities && isRecord(capabilities.tools) ? capabilities.tools : null;
  const tools = toolsCapability?.supported === true;
  const structuredOutput =
    capabilities && typeof capabilities.structured_output === 'boolean'
      ? capabilities.structured_output
      : false;
  const temperature =
    capabilities && typeof capabilities.temperature === 'boolean'
      ? capabilities.temperature
      : null;
  const topP =
    capabilities && typeof capabilities.top_p === 'boolean'
      ? capabilities.top_p
      : null;

  const limit = isRecord(entry.limit) ? entry.limit : null;
  const contextLimit = finiteNumber(limit?.context);
  const outputLimit = finiteNumber(limit?.output);

  const cost = isRecord(entry.cost) ? entry.cost : null;
  const textCost = cost && isRecord(cost.text) ? cost.text : null;
  const inputCost = textCost && isRecord(textCost.input) ? textCost.input : null;
  const outputCost = textCost && isRecord(textCost.output) ? textCost.output : null;
  const inputPrice = finiteNumber(inputCost?.price);
  const outputPrice = finiteNumber(outputCost?.price);
  const free = inputPrice === 0 && outputPrice === 0;

  return {
    id,
    name,
    description,
    vision,
    tools,
    structuredOutput,
    contextLimit,
    outputLimit,
    inputPrice,
    outputPrice,
    free,
    temperature,
    topP,
  };
}

/** Parse the OpenCode Go catalog payload, keeping only usable chat models in API order. */
export function parseOpenCodeGoModels(payload: unknown): OpenCodeGoModel[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) return [];
  return payload.data
    .map(parseModel)
    .filter((model): model is OpenCodeGoModel => model !== null);
}

/** Derive a deterministic OpenCode Go session id from a stable user identifier. */
export function deriveOpenCodeGoSessionId(userId: string): string {
  return `ses_openbin_${crypto.createHash('sha256').update(userId).digest('hex').slice(0, 32)}`;
}

const CLIENT_SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

/**
 * Resolve a client-provided conversation session id, falling back to the
 * deterministic per-user session when the value is missing or invalid.
 */
export function resolveOpenCodeGoSessionId(requested: unknown, userId: string): string {
  if (typeof requested === 'string' && CLIENT_SESSION_ID_RE.test(requested)) {
    return requested;
  }
  return deriveOpenCodeGoSessionId(userId);
}

/** Fetch the public OpenCode Go model catalog with caching, in-flight dedupe, backoff, and stale fallback. */
export async function getOpenCodeGoModels(): Promise<OpenCodeGoModel[]> {
  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.models;
  }
  if (inFlight) return inFlight;
  // After a failed attempt, avoid hammering upstream for a minute. With a stale
  // cache serve it; without one fail fast instead of starting another slow fetch.
  if (lastAttemptAt !== null && now - lastAttemptAt < FAILURE_BACKOFF_MS) {
    if (cache) return cache.models;
    throw new AiAnalysisError('NETWORK_ERROR', 'Failed to load OpenCode Go models');
  }

  lastAttemptAt = Date.now();
  const request = (async () => {
    try {
      const response = await fetch(OPENCODE_GO_MODELS_URL, {
        headers: {
          Accept: 'application/json',
          'User-Agent': OPENCODE_GO_USER_AGENT,
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        const error = new Error(`OpenCode Go model catalog returned ${response.status}`) as Error & { status?: number };
        error.status = response.status;
        throw error;
      }
      const payload: unknown = await response.json();
      if (!isRecord(payload) || !Array.isArray(payload.data)) {
        throw new Error('OpenCode Go model catalog returned an invalid payload');
      }
      const models = parseOpenCodeGoModels(payload);
      cache = { models, fetchedAt: Date.now() };
      lastAttemptAt = null;
      return models;
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : undefined;
      const message = err instanceof Error ? err.message : 'Unknown error';
      log.warn('OpenCode Go model catalog refresh failed', { status, message });
      if (cache) return cache.models;
      throw new AiAnalysisError('NETWORK_ERROR', 'Failed to load OpenCode Go models');
    }
  })();

  inFlight = request;
  try {
    return await request;
  } finally {
    if (inFlight === request) inFlight = null;
  }
}

/** Synchronously look up a cached model's metadata (e.g. sampling capabilities). */
export function getCachedOpenCodeGoModel(modelId: string): OpenCodeGoModel | undefined {
  return cache?.models.find((model) => model.id === modelId);
}

/** Fire-and-forget catalog warm-up for startup/settings reads. Errors are ignored. */
export function warmOpenCodeGoCatalog(): void {
  void getOpenCodeGoModels().catch(() => {});
}

/**
 * Best-effort catalog warm-up for request paths. Returns immediately when the
 * catalog is already cached, and otherwise waits at most `maxWaitMs` so an
 * upstream catalog outage can never stall chat/test requests.
 */
export async function waitForOpenCodeGoCatalog(maxWaitMs = 1500): Promise<void> {
  if (cache) return;
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      getOpenCodeGoModels().catch(() => {}),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, maxWaitMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Clear module-level catalog cache state (tests only). */
export function resetOpenCodeGoCatalogCacheForTests(): void {
  cache = null;
  inFlight = null;
  lastAttemptAt = null;
}
