import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deriveOpenCodeGoSessionId,
  getCachedOpenCodeGoModel,
  getOpenCodeGoModels,
  OPENCODE_GO_MODELS_URL,
  OPENCODE_GO_USER_AGENT,
  parseOpenCodeGoModels,
  resetOpenCodeGoCatalogCacheForTests,
  resolveOpenCodeGoSessionId,
  waitForOpenCodeGoCatalog,
} from '../opencodeGo.js';

const CATALOG_PAYLOAD = {
  object: 'list',
  data: [
    {
      id: 'm-chat',
      name: 'Chat One',
      type: 'chat',
      description: 'A chat model',
      modalities: { input: ['text', 'image/jpeg'] },
      capabilities: {
        tools: { supported: true },
        structured_output: true,
        temperature: false,
        top_p: true,
      },
      limit: { context: 128000, output: 8192 },
      cost: { text: { input: { price: 0.5 }, output: { price: 1.5 } } },
    },
    {
      id: 'm-free',
      name: 'Free Chat',
      type: 'chat',
      description: null,
      modalities: { input: ['text'] },
      capabilities: { tools: { supported: false }, structured_output: null },
      limit: {},
      cost: { text: { input: { price: 0 }, output: { price: 0 } } },
    },
    { id: 'm-embed', name: 'Embed', type: 'embedding' },
    { id: 'm-decision', name: 'Decision', type: 'decision' },
    { id: 'm-missing-name', type: 'chat' },
  ],
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('parseOpenCodeGoModels', () => {
  it('filters to valid chat models and maps fields in API order', () => {
    const models = parseOpenCodeGoModels(CATALOG_PAYLOAD);

    expect(models.map((m) => m.id)).toEqual(['m-chat', 'm-free', 'm-missing-name']);
    expect(models[0]).toEqual({
      id: 'm-chat',
      name: 'Chat One',
      description: 'A chat model',
      vision: true,
      tools: true,
      structuredOutput: true,
      contextLimit: 128000,
      outputLimit: 8192,
      inputPrice: 0.5,
      outputPrice: 1.5,
      free: false,
      temperature: false,
      topP: true,
    });
    expect(models[1]).toEqual({
      id: 'm-free',
      name: 'Free Chat',
      description: null,
      vision: false,
      tools: false,
      structuredOutput: false,
      contextLimit: null,
      outputLimit: null,
      inputPrice: 0,
      outputPrice: 0,
      free: true,
      temperature: null,
      topP: null,
    });
    expect(models[2].name).toBe('m-missing-name');
  });

  it('skips malformed entries and invalid top-level payloads', () => {
    const models = parseOpenCodeGoModels({
      data: [
        null,
        'string',
        42,
        {},
        { id: '   ', type: 'chat' },
        { id: 123, type: 'chat' },
        { id: 'ok', type: 'chat', modalities: 'bad', capabilities: [], cost: 'nope', limit: null },
      ],
    });

    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({
      id: 'ok',
      vision: false,
      tools: false,
      structuredOutput: false,
      contextLimit: null,
      outputLimit: null,
      inputPrice: null,
      outputPrice: null,
      free: false,
      temperature: null,
      topP: null,
    });

    expect(parseOpenCodeGoModels(null)).toEqual([]);
    expect(parseOpenCodeGoModels([])).toEqual([]);
    expect(parseOpenCodeGoModels({})).toEqual([]);
    expect(parseOpenCodeGoModels({ data: 'nope' })).toEqual([]);
  });
});

describe('deriveOpenCodeGoSessionId', () => {
  it('is deterministic, prefixed, and differs per user', () => {
    const a = deriveOpenCodeGoSessionId('user-1');
    const b = deriveOpenCodeGoSessionId('user-1');
    const c = deriveOpenCodeGoSessionId('user-2');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^ses_openbin_[0-9a-f]{32}$/);
  });
});

describe('resolveOpenCodeGoSessionId', () => {
  it('accepts valid client session ids and keeps them stable per conversation', () => {
    const a = resolveOpenCodeGoSessionId('conversation_abc-123', 'user-1');
    const b = resolveOpenCodeGoSessionId('conversation_abc-123', 'user-1');
    const c = resolveOpenCodeGoSessionId('conversation_xyz-987', 'user-1');

    expect(a).toBe('conversation_abc-123');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('falls back to the per-user session for invalid or missing values', () => {
    const fallback = deriveOpenCodeGoSessionId('user-1');
    expect(resolveOpenCodeGoSessionId(undefined, 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId(null, 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId('short', 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId('has spaces in it', 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId('bad$chars!!', 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId(12345678, 'user-1')).toBe(fallback);
    expect(resolveOpenCodeGoSessionId('a'.repeat(129), 'user-1')).toBe(fallback);
  });
});

describe('OpenCode Go catalog cache', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetOpenCodeGoCatalogCacheForTests();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    resetOpenCodeGoCatalogCacheForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetches once, caches the parsed catalog, and exposes cached lookup', async () => {
    fetchMock.mockResolvedValue(jsonResponse(CATALOG_PAYLOAD));

    const first = await getOpenCodeGoModels();
    const second = await getOpenCodeGoModels();

    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      OPENCODE_GO_MODELS_URL,
      expect.objectContaining({
        headers: expect.objectContaining({ 'User-Agent': OPENCODE_GO_USER_AGENT }),
      }),
    );
    expect(getCachedOpenCodeGoModel('m-chat')?.temperature).toBe(false);
    expect(getCachedOpenCodeGoModel('m-free')?.temperature).toBeNull();
    expect(getCachedOpenCodeGoModel('missing')).toBeUndefined();
  });

  it('dedupes concurrent in-flight requests', async () => {
    let resolveFetch!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    fetchMock.mockReturnValue(pending);

    const first = getOpenCodeGoModels();
    const second = getOpenCodeGoModels();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch(jsonResponse(CATALOG_PAYLOAD));
    const [a, b] = await Promise.all([first, second]);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns stale cache when a refresh fails after TTL expiry', async () => {
    const base = 1_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
    fetchMock.mockResolvedValueOnce(jsonResponse(CATALOG_PAYLOAD));

    const initial = await getOpenCodeGoModels();
    expect(initial).toHaveLength(3);

    nowSpy.mockReturnValue(base + 10 * 60 * 1000 + 1);
    fetchMock.mockRejectedValueOnce(new Error('network down'));

    const stale = await getOpenCodeGoModels();
    expect(stale).toEqual(initial);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('backs off after a failed refresh with a stale cache and retries after the backoff window', async () => {
    const base = 1_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
    fetchMock.mockResolvedValueOnce(jsonResponse(CATALOG_PAYLOAD));

    const initial = await getOpenCodeGoModels();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const expired = base + 10 * 60 * 1000 + 1;
    nowSpy.mockReturnValue(expired);
    fetchMock.mockRejectedValueOnce(new Error('network down'));

    const stale = await getOpenCodeGoModels();
    expect(stale).toEqual(initial);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Within the 60s backoff window, repeated requests return stale cache without fetching.
    nowSpy.mockReturnValue(expired + 30 * 1000);
    const stillStale = await getOpenCodeGoModels();
    expect(stillStale).toEqual(initial);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // After the backoff window, refresh is attempted again.
    nowSpy.mockReturnValue(expired + 60 * 1000 + 1);
    fetchMock.mockResolvedValueOnce(jsonResponse(CATALOG_PAYLOAD));
    const refreshed = await getOpenCodeGoModels();
    expect(refreshed).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('throws AiAnalysisError when no cache exists and the fetch fails', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));

    await expect(getOpenCodeGoModels()).rejects.toMatchObject({
      name: 'AiAnalysisError',
      code: 'NETWORK_ERROR',
      message: 'Failed to load OpenCode Go models',
    });
    expect(getCachedOpenCodeGoModel('m-chat')).toBeUndefined();
  });

  it('fails fast without a cache during the failure backoff and retries after it expires', async () => {
    const base = 1_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base);
    fetchMock.mockRejectedValueOnce(new Error('network down'));

    await expect(getOpenCodeGoModels()).rejects.toMatchObject({
      name: 'AiAnalysisError',
      code: 'NETWORK_ERROR',
      message: 'Failed to load OpenCode Go models',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Within the backoff window, fail immediately without starting a new fetch.
    nowSpy.mockReturnValue(base + 30 * 1000);
    await expect(getOpenCodeGoModels()).rejects.toMatchObject({
      name: 'AiAnalysisError',
      code: 'NETWORK_ERROR',
      message: 'Failed to load OpenCode Go models',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // After the backoff window, retry upstream.
    nowSpy.mockReturnValue(base + 60 * 1000 + 1);
    fetchMock.mockResolvedValueOnce(jsonResponse(CATALOG_PAYLOAD));
    const models = await getOpenCodeGoModels();
    expect(models).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waitForOpenCodeGoCatalog returns immediately when a cache exists', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(CATALOG_PAYLOAD));
    await getOpenCodeGoModels();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const startedAt = Date.now();
    await waitForOpenCodeGoCatalog(1000);
    expect(Date.now() - startedAt).toBeLessThan(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('waitForOpenCodeGoCatalog bounds waiting on a hanging catalog fetch', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));

    const startedAt = Date.now();
    await waitForOpenCodeGoCatalog(25);
    const elapsed = Date.now() - startedAt;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(elapsed).toBeLessThan(1000);
  });

  it('throws when the catalog response is not ok or has an invalid shape', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'nope' }, 500));
    await expect(getOpenCodeGoModels()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'Failed to load OpenCode Go models',
    });

    resetOpenCodeGoCatalogCacheForTests();
    fetchMock.mockResolvedValueOnce(jsonResponse({ object: 'list' }));
    await expect(getOpenCodeGoModels()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'Failed to load OpenCode Go models',
    });
  });
});
