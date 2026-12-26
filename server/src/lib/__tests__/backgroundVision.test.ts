import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  resolveUserModel: vi.fn(),
  loadPhotosForAnalysis: vi.fn(),
  resizeImageForAi: vi.fn(),
  streamAiToWriter: vi.fn(),
  getCachedOpenCodeGoModel: vi.fn(),
  config: { aiMock: false },
}));

vi.mock('../aiStreamHandler.js', () => ({
  resolveUserModel: mocks.resolveUserModel,
}));

vi.mock('../aiPhotoLoader.js', () => ({
  loadPhotosForAnalysis: mocks.loadPhotosForAnalysis,
}));

vi.mock('../aiImageResize.js', () => ({
  resizeImageForAi: mocks.resizeImageForAi,
}));

vi.mock('../aiStream.js', () => ({
  streamAiToWriter: mocks.streamAiToWriter,
}));

vi.mock('../opencodeGo.js', () => ({
  getCachedOpenCodeGoModel: mocks.getCachedOpenCodeGoModel,
}));

vi.mock('../config.js', () => ({
  config: mocks.config,
}));

import { analyzeStoredBin } from '../backgroundVision.js';
import { DEFAULT_AI_PROMPT } from '../defaultPrompts.js';

function makeSettings(overrides: Record<string, unknown> = {}) {
  return {
    config: { provider: 'openai', apiKey: 'sk_test_secret_key', model: 'gpt-vision', endpointUrl: null },
    custom_prompt: null,
    command_prompt: null,
    query_prompt: null,
    structure_prompt: null,
    reorganization_prompt: null,
    tag_suggestion_prompt: null,
    temperature: null,
    max_tokens: null,
    top_p: null,
    request_timeout: 300,
    task_model_overrides: null,
    ...overrides,
  };
}

function primeResolve(options: {
  settings?: Record<string, unknown>;
  provider?: string;
  model?: string;
  vision?: boolean;
} = {}) {
  const settings = makeSettings(options.settings);
  const taskConfig = {
    provider: options.provider ?? settings.config.provider,
    apiKey: settings.config.apiKey,
    model: options.model ?? settings.config.model,
    endpointUrl: null,
  };
  mocks.resolveUserModel.mockResolvedValueOnce({
    settings,
    model: { modelId: taskConfig.model },
    config: taskConfig,
  });
  if (options.provider === 'opencode-go') {
    mocks.getCachedOpenCodeGoModel.mockReturnValueOnce(
      options.vision === false ? { id: taskConfig.model, vision: false } : { id: taskConfig.model, vision: true },
    );
  }
  return settings;
}

function primePhotos(count = 1) {
  const images = Array.from({ length: count }, (_, i) => ({
    buffer: Buffer.from(`ORIGINAL_${i}`),
    mimeType: 'image/jpeg',
  }));
  mocks.loadPhotosForAnalysis.mockResolvedValueOnce({ images, locationId: 'loc-1' });
  for (let i = 0; i < count; i++) {
    mocks.resizeImageForAi.mockResolvedValueOnce({
      buffer: Buffer.from(`RESIZED_${i}`),
      mimeType: 'image/webp',
    });
  }
  return images;
}

function streamReturns(payload: unknown) {
  mocks.streamAiToWriter.mockResolvedValueOnce(JSON.stringify(payload));
}

async function captureError(promise: Promise<unknown>): Promise<Error & { retryable?: true }> {
  try {
    await promise;
  } catch (err) {
    return err as Error & { retryable?: true };
  }
  throw new Error('Expected promise to reject');
}

const SIGNAL = new AbortController().signal;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.config.aiMock = false;
  mocks.resizeImageForAi.mockResolvedValue({ buffer: Buffer.from('RESIZED'), mimeType: 'image/webp' });
});

describe('analyzeStoredBin', () => {
  it('uses stored photos, resizes them, streams with vision defaults, and normalizes result', async () => {
    primePhotos(1);
    primeResolve();
    streamReturns({
      name: '  Tools Bin  ',
      items: [
        { name: ' Hammer ', quantity: 2 },
        { name: 'Fractional', quantity: 2.5 },
        { name: 'Negative', quantity: -3 },
        { name: 'Zero', quantity: 0 },
        { name: 'Huge', quantity: 10001 },
        { name: 'Null qty', quantity: null },
        { name: 'One', quantity: 1 },
        { name: 'Max', quantity: 10000 },
        { name: '   ', quantity: 3 },
      ],
    });

    const controller = new AbortController();
    const result = await analyzeStoredBin('user-1', ['photo-1'], 'Also contains a red flashlight', controller.signal);

    expect(result).toEqual({
      name: 'Tools Bin',
      items: [
        { name: 'Hammer', quantity: 2 },
        { name: 'Fractional', quantity: null },
        { name: 'Negative', quantity: null },
        { name: 'Zero', quantity: null },
        { name: 'Huge', quantity: null },
        { name: 'Null qty', quantity: null },
        { name: 'One', quantity: 1 },
        { name: 'Max', quantity: 10000 },
      ],
    });

    expect(mocks.loadPhotosForAnalysis).toHaveBeenCalledWith(['photo-1'], 'user-1');
    expect(mocks.resolveUserModel).toHaveBeenCalledWith('user-1', 'analysis');
    expect(mocks.resizeImageForAi).toHaveBeenCalledWith(Buffer.from('ORIGINAL_0'), 'image/jpeg');
    expect(mocks.streamAiToWriter).toHaveBeenCalledTimes(1);

    const [, model, options] = mocks.streamAiToWriter.mock.calls[0];
    expect(model).toEqual({ modelId: 'gpt-vision' });
    expect(options.system).toContain(DEFAULT_AI_PROMPT);
    expect(options.maxTokens).toBe(10000);
    expect(options.temperature).toBe(0.3);
    expect(options.topP).toBeUndefined();
    expect(options.schema).toBeDefined();
    expect(options.abortSignal).toBeInstanceOf(AbortSignal);
    expect(options.abortSignal.aborted).toBe(false);
    expect(Array.isArray(options.userContent)).toBe(true);
    expect(options.userContent[0]).toEqual({
      type: 'image',
      image: Buffer.from('RESIZED_0'),
      mimeType: 'image/webp',
    });
    expect(options.userContent[1]).toEqual({
      type: 'text',
      text: expect.stringContaining('Also contains a red flashlight'),
    });

    controller.abort();
    expect(options.abortSignal.aborted).toBe(true);
  });

  it('uses the multi-image prompt, custom settings, and multi-image token budget', async () => {
    primePhotos(2);
    primeResolve({
      settings: {
        custom_prompt: 'Custom bin prompt',
        temperature: 0.7,
        top_p: 0.9,
        request_timeout: 60,
        max_tokens: 1234,
      },
    });
    streamReturns({ name: 'Bin', items: [] });

    await analyzeStoredBin('user-1', ['photo-1', 'photo-2'], '', SIGNAL);

    expect(mocks.resizeImageForAi).toHaveBeenCalledTimes(2);
    const [, , options] = mocks.streamAiToWriter.mock.calls[0];
    expect(options.system).toContain('Custom bin prompt');
    expect(options.maxTokens).toBe(10000);
    expect(options.temperature).toBe(0.7);
    expect(options.topP).toBe(0.9);
    expect(options.userContent).toHaveLength(3);
    expect(options.userContent[0].image).toEqual(Buffer.from('RESIZED_0'));
    expect(options.userContent[1].image).toEqual(Buffer.from('RESIZED_1'));
    expect(options.userContent[2].text).toContain('2 photos attached');
  });

  it('returns a deterministic-shaped mock result without touching photos or the model when aiMock is enabled', async () => {
    mocks.config.aiMock = true;

    const result = await analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL);

    expect(result.name).toMatch(/^Test Bin /);
    expect(result.items.length).toBeGreaterThan(0);
    for (const item of result.items) {
      expect(item).toEqual({ name: expect.any(String), quantity: null });
    }
    expect(mocks.loadPhotosForAnalysis).not.toHaveBeenCalled();
    expect(mocks.resolveUserModel).not.toHaveBeenCalled();
    expect(mocks.streamAiToWriter).not.toHaveBeenCalled();
  });

  it('rejects missing photo access with a non-retryable error', async () => {
    mocks.loadPhotosForAnalysis.mockResolvedValueOnce(null);

    const err = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('Photo not found or access denied');
    expect('retryable' in err).toBe(false);
    expect(mocks.resolveUserModel).not.toHaveBeenCalled();
    expect(mocks.streamAiToWriter).not.toHaveBeenCalled();
  });

  it('rejects an empty photo list without calling the loader', async () => {
    const err = await captureError(analyzeStoredBin('user-1', [], '', SIGNAL));

    expect(err).toBeInstanceOf(Error);
    expect('retryable' in err).toBe(false);
    expect(mocks.loadPhotosForAnalysis).not.toHaveBeenCalled();
  });

  it('rejects OpenCode Go models without vision before resizing or streaming', async () => {
    primePhotos(1);
    primeResolve({ provider: 'opencode-go', model: 'text-only', vision: false });

    const err = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));

    expect(err.message).toContain('does not support image analysis');
    expect('retryable' in err).toBe(false);
    expect(mocks.getCachedOpenCodeGoModel).toHaveBeenCalledWith('text-only');
    expect(mocks.resizeImageForAi).not.toHaveBeenCalled();
    expect(mocks.streamAiToWriter).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON and schema-invalid output as non-retryable', async () => {
    primePhotos(1);
    primeResolve();
    mocks.streamAiToWriter.mockResolvedValueOnce('not-json');
    const jsonErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
    expect(jsonErr.message).toContain('not valid JSON');
    expect('retryable' in jsonErr).toBe(false);

    primePhotos(1);
    primeResolve();
    streamReturns({ name: 123, items: 'nope' });
    const schemaErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
    expect(schemaErr.message).toContain('expected format');
    expect('retryable' in schemaErr).toBe(false);
  });

  it('marks rate limit, network, and 5xx provider errors as retryable', async () => {
    const cases: Array<{ code: string; message: string }> = [
      { code: 'RATE_LIMITED', message: 'Rate limited by provider — try again later' },
      { code: 'NETWORK_ERROR', message: 'Cannot connect to AI endpoint — check your endpoint URL' },
      { code: 'PROVIDER_ERROR', message: 'Provider returned 503: upstream unavailable' },
      { code: 'PROVIDER_ERROR', message: 'fetch failed' },
    ];

    for (const failure of cases) {
      primePhotos(1);
      primeResolve();
      mocks.streamAiToWriter.mockImplementationOnce(async (write: (event: object) => void) => {
        write({ type: 'error', ...failure });
        return null;
      });

      const err = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
      expect(err).toBeInstanceOf(Error);
      expect(err.retryable).toBe(true);
      expect(err.message).not.toContain('sk_test_secret_key');
    }
  });

  it('does not mark non-transient provider errors as retryable', async () => {
    const failures = [
      { code: 'PROVIDER_ERROR', message: 'Provider returned 400: bad request' },
      { code: 'INVALID_KEY', message: 'Invalid API key — check your AI provider settings' },
      { code: 'MODEL_NOT_FOUND', message: 'Model not found — check your AI provider settings' },
      { code: 'TRUNCATED_RESPONSE', message: 'AI response was cut short' },
    ];

    for (const failure of failures) {
      primePhotos(1);
      primeResolve();
      mocks.streamAiToWriter.mockImplementationOnce(async (write: (event: object) => void) => {
        write({ type: 'error', ...failure });
        return null;
      });

      const err = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
      expect(err).toBeInstanceOf(Error);
      expect('retryable' in err).toBe(false);
    }
  });

  it('marks provider timeouts as retryable', async () => {
    primePhotos(1);
    primeResolve({ settings: { request_timeout: 0.01 } });
    mocks.streamAiToWriter.mockImplementationOnce(async (write: (event: object) => void, _model: unknown, options: { abortSignal: AbortSignal }) => {
      await new Promise<void>((resolve) => {
        if (options.abortSignal.aborted) resolve();
        else options.abortSignal.addEventListener('abort', () => resolve(), { once: true });
      });
      write({ type: 'error', code: 'NETWORK_ERROR', message: 'aborted' });
      return null;
    });

    const err = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));

    expect(err.message).toContain('timed out');
    expect(err.retryable).toBe(true);
  });

  it('does not mark caller aborts as retryable', async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const earlyErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', preAborted.signal));
    expect(earlyErr.message).toContain('aborted');
    expect('retryable' in earlyErr).toBe(false);
    expect(mocks.loadPhotosForAnalysis).not.toHaveBeenCalled();

    primePhotos(1);
    primeResolve();
    const controller = new AbortController();
    mocks.streamAiToWriter.mockImplementationOnce(async (write: (event: object) => void) => {
      controller.abort();
      write({ type: 'error', code: 'NETWORK_ERROR', message: 'aborted' });
      return null;
    });
    const midErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', controller.signal));
    expect(midErr.message).toContain('aborted');
    expect('retryable' in midErr).toBe(false);
  });

  it('maps thrown provider errors and redacts secrets from error messages', async () => {
    primePhotos(1);
    const settings = primeResolve();
    mocks.streamAiToWriter.mockRejectedValueOnce(
      Object.assign(new Error(`Provider returned 502: bad key ${settings.config.apiKey}`), {
        name: 'AI_APICallError',
        status: 502,
      }),
    );

    const transientErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
    expect(transientErr.retryable).toBe(true);
    expect(transientErr.message).not.toContain('sk_test_secret_key');

    primePhotos(1);
    primeResolve();
    mocks.streamAiToWriter.mockRejectedValueOnce(
      Object.assign(new Error('Provider returned 401: invalid key'), {
        name: 'AI_APICallError',
        status: 401,
      }),
    );
    const permanentErr = await captureError(analyzeStoredBin('user-1', ['photo-1'], '', SIGNAL));
    expect('retryable' in permanentErr).toBe(false);
  });
});
