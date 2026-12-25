import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../aiImageResize.js', () => ({
  resizeImageForAi: vi.fn(async () => ({
    buffer: Buffer.from('RESIZED'),
    mimeType: 'image/webp',
  })),
}));

vi.mock('../aiStream.js', () => ({
  pipeAiStreamToResponse: vi.fn(async () => {}),
  withClientDisconnect: vi.fn((_req: unknown, base?: AbortSignal) => base ?? new AbortController().signal),
}));

vi.mock('../aiSettings.js', () => ({
  getUserAiSettings: vi.fn(async () => ({
    config: { provider: 'openai', apiKey: 'k', model: 'm', endpointUrl: null },
    custom_prompt: null,
    max_tokens: 4096,
    temperature: 0.3,
    top_p: undefined,
    request_timeout: 300,
  })),
  getConfigForTask: vi.fn(() => ({ provider: 'openai', apiKey: 'k', model: 'm', endpointUrl: null })),
}));

vi.mock('../taskRouting.js', () => ({
  resolveTaskConfig: vi.fn(async () => ({ provider: 'openai', apiKey: 'k', model: 'm', endpointUrl: null })),
  TASK_GROUP_MAP: { analysis: 'vision' },
}));

vi.mock('../sdkProviderFactory.js', () => ({
  createSdkModel: vi.fn(() => ({})),
}));

vi.mock('../aiSsrf.js', () => ({
  resolvePinnedFetch: vi.fn(async () => undefined),
}));

vi.mock('../opencodeGo.js', () => ({
  getCachedOpenCodeGoModel: vi.fn(),
  waitForOpenCodeGoCatalog: vi.fn(async () => {}),
  resolveOpenCodeGoSessionId: vi.fn((requested: unknown, userId: string) =>
    typeof requested === 'string' && requested.length >= 8 ? requested : `derived_${userId}`,
  ),
}));

vi.mock('../binAccess.js', () => ({
  verifyOptionalLocationMembership: vi.fn(async () => true),
}));

vi.mock('../aiProviders.js', () => ({
  buildSystemPrompt: vi.fn(() => 'system'),
  buildAnalysisUserText: vi.fn(() => 'text'),
  IMAGE_TOKENS_SINGLE: 10000,
  IMAGE_TOKENS_MULTI: 10000,
}));

vi.mock('../config.js', () => ({
  isDemoUser: vi.fn(() => false),
}));

vi.mock('../aiSchemas.js', () => ({
  AiSuggestionsSchema: {},
}));

import { resizeImageForAi } from '../aiImageResize.js';
import { buildAnalysisUserText } from '../aiProviders.js';
import { resolvePinnedFetch } from '../aiSsrf.js';
import { pipeAiStreamToResponse } from '../aiStream.js';
import { defaultAnalysisUserContent, resolveUserModel, runAnalysisStream } from '../aiStreamHandler.js';
import { getCachedOpenCodeGoModel, waitForOpenCodeGoCatalog } from '../opencodeGo.js';
import { createSdkModel } from '../sdkProviderFactory.js';
import { resolveTaskConfig } from '../taskRouting.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('runAnalysisStream', () => {
  it('calls resizeImageForAi and uses the resized buffer for image parts', async () => {
    const originalBuffer = Buffer.from('ORIGINAL');
    const capturedImageParts: Array<{ image: Buffer; mimeType: string }> = [];

    const buildUserContent = vi.fn((args: { imageParts: Array<{ type: 'image'; image: Buffer; mimeType: string }>; imageCount: number }) => {
      for (const part of args.imageParts) {
        capturedImageParts.push({ image: part.image, mimeType: part.mimeType });
      }
      return 'mock-content' as unknown as import('ai').UserContent;
    });

    const mockReq = { user: { id: 'user-1' }, once: vi.fn().mockReturnThis() } as unknown as Request;
    const mockRes = {} as Response;

    await runAnalysisStream({
      req: mockReq,
      res: mockRes,
      images: [{ buffer: originalBuffer, mimeType: 'image/jpeg' }],
      locationId: 'loc-1',
      buildSystem: () => 'sys',
      buildUserContent,
    });

    expect(resizeImageForAi).toHaveBeenCalledTimes(1);
    expect(resizeImageForAi).toHaveBeenCalledWith(originalBuffer, 'image/jpeg');
    expect(capturedImageParts).toHaveLength(1);
    expect(capturedImageParts[0].image).toEqual(Buffer.from('RESIZED'));
    expect(capturedImageParts[0].mimeType).toBe('image/webp');
  });

  it('forwards userText and currentItems to buildUserContent', async () => {
    const buildUserContent = vi.fn(() => 'mock-content' as unknown as import('ai').UserContent);
    const mockReq = { user: { id: 'user-1' }, once: vi.fn().mockReturnThis() } as unknown as Request;
    const mockRes = {} as Response;
    const currentItems = [{ name: 'Tape', quantity: 2 }];

    await runAnalysisStream({
      req: mockReq,
      res: mockRes,
      images: [{ buffer: Buffer.from('IMG'), mimeType: 'image/jpeg' }],
      userText: 'three rolls of tape',
      currentItems,
      buildSystem: () => 'sys',
      buildUserContent,
    });

    expect(buildUserContent).toHaveBeenCalledWith(
      expect.objectContaining({
        imageCount: 1,
        userText: 'three rolls of tape',
        currentItems,
      }),
    );
  });

  it('rejects image analysis when the resolved OpenCode Go model lacks vision', async () => {
    vi.mocked(resolveTaskConfig).mockResolvedValueOnce({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test',
      model: 'text-only-model',
      endpointUrl: null,
      sessionId: 'ses_test',
    });
    vi.mocked(getCachedOpenCodeGoModel).mockReturnValueOnce({
      id: 'text-only-model',
      name: 'Text Only',
      description: null,
      vision: false,
      tools: true,
      structuredOutput: true,
      contextLimit: null,
      outputLimit: null,
      inputPrice: null,
      outputPrice: null,
      free: false,
      temperature: true,
      topP: true,
    });

    const mockReq = {
      user: { id: 'user-1' },
      body: { aiSessionId: 'conversation-session-1' },
      once: vi.fn().mockReturnThis(),
    } as unknown as Request;
    const mockRes = {} as Response;

    await expect(
      runAnalysisStream({
        req: mockReq,
        res: mockRes,
        images: [{ buffer: Buffer.from('IMG'), mimeType: 'image/jpeg' }],
        buildSystem: () => 'sys',
        buildUserContent: () => 'content' as unknown as import('ai').UserContent,
      }),
    ).rejects.toThrow(
      'Selected OpenCode Go model does not support image analysis. Choose a vision-capable model in AI settings.',
    );

    expect(resolveTaskConfig).toHaveBeenCalledWith('user-1', 'vision', expect.anything(), 'conversation-session-1');
    expect(waitForOpenCodeGoCatalog).toHaveBeenCalled();
    expect(resizeImageForAi).not.toHaveBeenCalled();
    expect(pipeAiStreamToResponse).not.toHaveBeenCalled();
  });

  it('allows image analysis when cached OpenCode Go model supports vision', async () => {
    vi.mocked(resolveTaskConfig).mockResolvedValueOnce({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test',
      model: 'vision-model',
      endpointUrl: null,
      sessionId: 'ses_test',
    });
    vi.mocked(getCachedOpenCodeGoModel).mockReturnValueOnce({
      id: 'vision-model',
      name: 'Vision',
      description: null,
      vision: true,
      tools: true,
      structuredOutput: true,
      contextLimit: null,
      outputLimit: null,
      inputPrice: null,
      outputPrice: null,
      free: false,
      temperature: true,
      topP: true,
    });

    const mockReq = { user: { id: 'user-1' }, once: vi.fn().mockReturnThis() } as unknown as Request;
    const mockRes = {} as Response;

    await runAnalysisStream({
      req: mockReq,
      res: mockRes,
      images: [{ buffer: Buffer.from('IMG'), mimeType: 'image/jpeg' }],
      buildSystem: () => 'sys',
      buildUserContent: () => 'content' as unknown as import('ai').UserContent,
    });

    expect(resizeImageForAi).toHaveBeenCalledTimes(1);
    expect(pipeAiStreamToResponse).toHaveBeenCalledTimes(1);
  });
});

describe('defaultAnalysisUserContent', () => {
  it('forwards userText and currentItems to buildAnalysisUserText', () => {
    const currentItems = [{ name: 'Tape', quantity: 2 }];
    defaultAnalysisUserContent({
      imageParts: [],
      imageCount: 2,
      userText: 'three rolls of tape',
      currentItems,
    });

    expect(buildAnalysisUserText).toHaveBeenCalledWith(
      2,
      { userText: 'three rolls of tape', currentItems },
    );
  });
});

describe('resolveUserModel', () => {
  it('loads catalog and skips pinned fetch for opencode-go, exposing task config', async () => {
    vi.mocked(resolveTaskConfig).mockResolvedValueOnce({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test',
      model: 'deepseek-v4.1-flash',
      endpointUrl: 'https://leaked.example/v1',
      sessionId: 'conversation-session-1',
    });

    const result = await resolveUserModel('user-1', 'analysis', false, 'conversation-session-1');

    expect(result.config).toEqual({
      provider: 'opencode-go',
      apiKey: 'oc_sk_test',
      model: 'deepseek-v4.1-flash',
      endpointUrl: null,
      sessionId: 'conversation-session-1',
    });
    expect(waitForOpenCodeGoCatalog).toHaveBeenCalledTimes(1);
    expect(resolvePinnedFetch).not.toHaveBeenCalled();
    expect(createSdkModel).toHaveBeenCalledWith(
      {
        provider: 'opencode-go',
        apiKey: 'oc_sk_test',
        model: 'deepseek-v4.1-flash',
        endpointUrl: null,
        sessionId: 'conversation-session-1',
      },
      undefined,
    );
  });
});
