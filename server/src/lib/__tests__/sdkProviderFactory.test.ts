import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createOpenAICompatibleMock } = vi.hoisted(() => ({
  createOpenAICompatibleMock: vi.fn(),
}));

vi.mock('@ai-sdk/openai-compatible', () => ({
  createOpenAICompatible: createOpenAICompatibleMock,
}));

import {
  getOpenCodeGoModels,
  OPENCODE_GO_BASE_URL,
  OPENCODE_GO_USER_AGENT,
  resetOpenCodeGoCatalogCacheForTests,
} from '../opencodeGo.js';
import {
  createSdkModel,
  transformOpenCodeGoRequestBody,
} from '../sdkProviderFactory.js';

const CATALOG = {
  object: 'list',
  data: [
    {
      id: 'no-temp-no-topp',
      name: 'No Sampling',
      type: 'chat',
      capabilities: { temperature: false, top_p: false },
    },
    {
      id: 'temp-ok-topp-ok',
      name: 'All Sampling',
      type: 'chat',
      capabilities: { temperature: true, top_p: true },
    },
    {
      id: 'temp-false-topp-ok',
      name: 'TopP Only',
      type: 'chat',
      capabilities: { temperature: false, top_p: true },
    },
    {
      id: 'temp-ok-topp-false',
      name: 'Temp Only',
      type: 'chat',
      capabilities: { temperature: true, top_p: false },
    },
    {
      id: 'structured',
      name: 'Structured',
      type: 'chat',
      capabilities: { structured_output: true },
    },
    { id: 'temp-unspecified', name: 'Unspecified', type: 'chat' },
  ],
};

async function seedCatalog(): Promise<void> {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(CATALOG), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  await getOpenCodeGoModels();
}

describe('sdkProviderFactory opencode-go', () => {
  beforeEach(() => {
    resetOpenCodeGoCatalogCacheForTests();
    createOpenAICompatibleMock.mockReset();
    createOpenAICompatibleMock.mockImplementation(
      (_options: Record<string, any>) => (modelId: string) => ({
        modelId,
        provider: 'opencode-go',
      }),
    );
  });

  afterEach(() => {
    resetOpenCodeGoCatalogCacheForTests();
    vi.unstubAllGlobals();
  });

  it('creates an OpenAI-compatible provider with fixed gateway URL and required headers', async () => {
    await seedCatalog();
    const customFetch = vi.fn() as unknown as typeof globalThis.fetch;

    const model = createSdkModel(
      {
        provider: 'opencode-go',
        apiKey: 'oc_sk_test',
        model: 'no-temp-no-topp',
        endpointUrl: 'https://ignored.example/v1',
        sessionId: 'ses_test_session',
      },
      customFetch,
    );

    expect(createOpenAICompatibleMock).toHaveBeenCalledTimes(1);
    const options = createOpenAICompatibleMock.mock.calls[0][0] as Record<string, any>;
    expect(options.name).toBe('opencode-go');
    expect(options.baseURL).toBe(OPENCODE_GO_BASE_URL);
    expect(options.apiKey).toBe('oc_sk_test');
    expect(options.headers).toEqual({
      'x-opencode-session': 'ses_test_session',
      'User-Agent': OPENCODE_GO_USER_AGENT,
    });
    expect(options.fetch).toBe(customFetch);
    expect(options.supportsStructuredOutputs).toBe(false);
    expect(model).toMatchObject({ modelId: 'no-temp-no-topp' });
  });

  it('uses a fixed local session id when sessionId is absent (no API-key fallback)', async () => {
    await seedCatalog();

    createSdkModel({
      provider: 'opencode-go',
      apiKey: 'oc_sk_fallback',
      model: 'temp-ok-topp-ok',
      endpointUrl: null,
    });

    const options = createOpenAICompatibleMock.mock.calls[0][0] as Record<string, any>;
    expect(options.headers['x-opencode-session']).toBe('ses_openbin_local');
  });

  it('passes supportsStructuredOutputs based on cached catalog metadata', async () => {
    await seedCatalog();

    createSdkModel({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test',
      model: 'structured',
      endpointUrl: null,
    });

    const options = createOpenAICompatibleMock.mock.calls[0][0] as Record<string, any>;
    expect(options.supportsStructuredOutputs).toBe(true);
  });

  it('strips temperature and top_p independently based on cached capabilities', async () => {
    await seedCatalog();

    const transformFor = (modelId: string) => {
      createOpenAICompatibleMock.mockClear();
      createSdkModel({
        provider: 'opencode-go',
        apiKey: 'oc_sk_test',
        model: modelId,
        endpointUrl: null,
      });
      const options = createOpenAICompatibleMock.mock.calls[0][0] as Record<string, any>;
      return options.transformRequestBody as (args: Record<string, any>) => Record<string, any>;
    };

    expect(
      transformFor('no-temp-no-topp')({ temperature: 0.3, top_p: 0.9, model: 'no-temp-no-topp', messages: [] }),
    ).toEqual({ model: 'no-temp-no-topp', messages: [] });

    expect(
      transformFor('temp-false-topp-ok')({ temperature: 0.3, top_p: 0.9, model: 'temp-false-topp-ok' }),
    ).toEqual({ top_p: 0.9, model: 'temp-false-topp-ok' });

    expect(
      transformFor('temp-ok-topp-false')({ temperature: 0.3, top_p: 0.9, model: 'temp-ok-topp-false' }),
    ).toEqual({ temperature: 0.3, model: 'temp-ok-topp-false' });

    const allSupported = transformFor('temp-ok-topp-ok');
    const input = { temperature: 0.3, top_p: 0.9, model: 'temp-ok-topp-ok' };
    expect(allSupported(input)).toBe(input);
  });

  it('leaves args untouched when model metadata is missing from cache', () => {
    const args = { temperature: 0.7, top_p: 0.8 };
    expect(transformOpenCodeGoRequestBody(args, 'unknown')).toBe(args);
    expect(transformOpenCodeGoRequestBody(args, 'temp-unspecified')).toBe(args);
  });
});
