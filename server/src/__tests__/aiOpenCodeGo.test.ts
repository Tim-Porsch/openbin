import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { testProviderConnectionMock } = vi.hoisted(() => ({
  testProviderConnectionMock: vi.fn(async (_config: unknown, _isDemoUser?: boolean) => {}),
}));

vi.mock('../lib/aiCaller.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/aiCaller.js')>();
  return { ...actual, testProviderConnection: testProviderConnectionMock };
});

import { createApp } from '../index.js';
import {
  deriveOpenCodeGoSessionId,
  OPENCODE_GO_DEFAULT_MODEL,
  OPENCODE_GO_MODELS_URL,
  OPENCODE_GO_USER_AGENT,
  resetOpenCodeGoCatalogCacheForTests,
} from '../lib/opencodeGo.js';
import { createTestUser } from './helpers.js';

const CATALOG = {
  object: 'list',
  data: [
    {
      id: 'deepseek-v4.1-flash',
      name: 'DeepSeek V4.1 Flash',
      type: 'chat',
      description: 'Fast chat model',
      modalities: { input: ['text', 'image/png'] },
      capabilities: {
        tools: { supported: true },
        structured_output: true,
        temperature: false,
      },
      limit: { context: 128000, output: 8192 },
      cost: { text: { input: { price: 0 }, output: { price: 0 } } },
    },
    {
      id: 'minimal-chat',
      name: 'Minimal Chat',
      type: 'chat',
      description: null,
      modalities: { input: ['text'] },
      capabilities: {},
      limit: {},
      cost: {},
    },
    { id: 'embed-1', name: 'Embedding', type: 'embedding' },
  ],
};

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

let app: Express;

beforeEach(() => {
  app = createApp();
  resetOpenCodeGoCatalogCacheForTests();
  testProviderConnectionMock.mockClear();
});

afterEach(() => {
  resetOpenCodeGoCatalogCacheForTests();
  vi.unstubAllGlobals();
});

describe('GET /api/ai/opencode-go/models', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/ai/opencode-go/models');
    expect(res.status).toBe(401);
  });

  it('returns the normalized chat model catalog', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(CATALOG));
    vi.stubGlobal('fetch', fetchMock);
    const { token } = await createTestUser(app);

    const res = await request(app)
      .get('/api/ai/opencode-go/models')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      OPENCODE_GO_MODELS_URL,
      expect.objectContaining({
        headers: expect.objectContaining({ 'User-Agent': OPENCODE_GO_USER_AGENT }),
      }),
    );
    expect(res.body).toEqual({
      models: [
        {
          id: 'deepseek-v4.1-flash',
          name: 'DeepSeek V4.1 Flash',
          description: 'Fast chat model',
          vision: true,
          tools: true,
          structuredOutput: true,
          contextLimit: 128000,
          outputLimit: 8192,
          inputPrice: 0,
          outputPrice: 0,
          free: true,
          temperature: false,
          topP: null,
        },
        {
          id: 'minimal-chat',
          name: 'Minimal Chat',
          description: null,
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
        },
      ],
    });
  });
});

describe('opencode-go settings and routing', () => {
  it('saves opencode-go settings with endpointUrl forced to null', async () => {
    const { token } = await createTestUser(app);

    const putRes = await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        provider: 'opencode-go',
        apiKey: 'oc_sk_test_key',
        model: OPENCODE_GO_DEFAULT_MODEL,
        endpointUrl: 'https://ignored.example/v1',
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.provider).toBe('opencode-go');
    expect(putRes.body.model).toBe(OPENCODE_GO_DEFAULT_MODEL);
    expect(putRes.body.endpointUrl).toBeNull();
    expect(putRes.body.taskOverrides).toEqual({});
    expect(putRes.body.taskOverridesEnvLocked).toEqual([]);

    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(CATALOG));
    vi.stubGlobal('fetch', fetchMock);
    const getRes = await request(app)
      .get('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.provider).toBe('opencode-go');
    expect(getRes.body.endpointUrl).toBeNull();
    // Reading settings for an opencode-go user warms the catalog without blocking.
    expect(fetchMock).toHaveBeenCalledWith(
      OPENCODE_GO_MODELS_URL,
      expect.objectContaining({
        headers: expect.objectContaining({ 'User-Agent': OPENCODE_GO_USER_AGENT }),
      }),
    );
  });

  it('forces endpointUrl to null for opencode-go task overrides', async () => {
    const { token } = await createTestUser(app);

    await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o' });

    const overrideRes = await request(app)
      .put('/api/ai/task-overrides/quickText')
      .set('Authorization', `Bearer ${token}`)
      .send({
        provider: 'opencode-go',
        model: OPENCODE_GO_DEFAULT_MODEL,
        endpointUrl: 'https://ignored.example/v1',
      });

    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.provider).toBe('opencode-go');
    expect(overrideRes.body.endpointUrl).toBeNull();

    const getRes = await request(app)
      .get('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.taskOverrides.quickText).toMatchObject({
      provider: 'opencode-go',
      model: OPENCODE_GO_DEFAULT_MODEL,
      endpointUrl: null,
    });

    // PUT /settings includes currently stored task overrides + env locks like GET.
    const putRes = await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o' });
    expect(putRes.status).toBe(200);
    expect(putRes.body.taskOverrides.quickText).toMatchObject({
      provider: 'opencode-go',
      model: OPENCODE_GO_DEFAULT_MODEL,
      endpointUrl: null,
      source: 'user',
    });
    expect(putRes.body.taskOverridesEnvLocked).toEqual([]);
  });

  it('passes sessionId and ignores endpointUrl when testing opencode-go', async () => {
    const { token, user } = await createTestUser(app);

    const res = await request(app)
      .post('/api/ai/test')
      .set('Authorization', `Bearer ${token}`)
      .send({
        provider: 'opencode-go',
        apiKey: 'oc_sk_test_key',
        model: OPENCODE_GO_DEFAULT_MODEL,
        endpointUrl: 'https://ignored.example/v1',
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(testProviderConnectionMock).toHaveBeenCalledTimes(1);
    const config = testProviderConnectionMock.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(config).toMatchObject({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test_key',
      model: OPENCODE_GO_DEFAULT_MODEL,
      endpointUrl: null,
      sessionId: deriveOpenCodeGoSessionId(user.id),
    });
  });

  it('rejects invalid providers when testing a connection', async () => {
    const { token } = await createTestUser(app);
    const res = await request(app)
      .post('/api/ai/test')
      .set('Authorization', `Bearer ${token}`)
      .send({ provider: 'invalid', apiKey: 'key', model: 'model' });
    expect(res.status).toBe(422);
    expect(testProviderConnectionMock).not.toHaveBeenCalled();
  });

  it('rejects transcription when the resolved provider is opencode-go', async () => {
    const { token } = await createTestUser(app);
    await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        provider: 'opencode-go',
        apiKey: 'oc_sk_test_key',
        model: OPENCODE_GO_DEFAULT_MODEL,
      });

    const res = await request(app)
      .post('/api/ai/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'audio.webm', contentType: 'audio/webm' });

    expect(res.status).toBe(422);
    expect(res.body.message).toContain('OpenCode Go does not support audio transcription');
  });
});
