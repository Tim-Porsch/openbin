import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL', 'AI_ENDPOINT_URL', 'AI_MOCK'] as const;
const originalEnv: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

let app: Express;
let token: string;
let getEnvAiConfig: typeof import('../lib/config.js').getEnvAiConfig;

beforeAll(async () => {
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
  process.env.AI_PROVIDER = 'opencode-go';
  process.env.AI_API_KEY = 'oc_sk_env_key';
  process.env.AI_MODEL = 'deepseek-v4.1-flash';
  process.env.AI_ENDPOINT_URL = 'https://ignored.example/v1';
  process.env.AI_MOCK = 'true';

  vi.resetModules();
  const configMod = await import('../lib/config.js');
  getEnvAiConfig = configMod.getEnvAiConfig;
  const { initialize } = await import('../db/init.js');
  await initialize();
  const { createApp } = await import('../index.js');
  const helpers = await import('./helpers.js');
  app = createApp();
  token = (await helpers.createTestUser(app)).token;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.resetModules();
  const { initialize } = await import('../db/init.js');
  await initialize();
});

describe('opencode-go env normalization and mock catalog', () => {
  it('returns endpointUrl null from getEnvAiConfig even when AI_ENDPOINT_URL is set', () => {
    expect(getEnvAiConfig()).toEqual({
      provider: 'opencode-go',
      apiKey: 'oc_sk_env_key',
      model: 'deepseek-v4.1-flash',
      endpointUrl: null,
    });
  });

  it('returns endpointUrl null from GET /api/ai/settings env fallback', async () => {
    const res = await request(app)
      .get('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('opencode-go');
    expect(res.body.model).toBe('deepseek-v4.1-flash');
    expect(res.body.endpointUrl).toBeNull();
    expect(res.body.source).toBe('env');
  });

  it('returns a static catalog in mock mode without fetching upstream', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await request(app)
      .get('/api/ai/opencode-go/models')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.body.models).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'deepseek-v4.1-flash',
          vision: true,
          tools: true,
          structuredOutput: true,
          free: false,
          temperature: true,
          topP: true,
          contextLimit: 1_000_000,
          outputLimit: 384_000,
        }),
      ]),
    );
  });
});
