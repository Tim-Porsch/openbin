import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OPENCODE_GO_BASE_URL,
  OPENCODE_GO_USER_AGENT,
  resetOpenCodeGoCatalogCacheForTests,
} from '../opencodeGo.js';
import { createSdkModel } from '../sdkProviderFactory.js';

describe('sdkProviderFactory opencode-go wire request', () => {
  afterEach(() => {
    resetOpenCodeGoCatalogCacheForTests();
  });

  it('sends URL, session header, bearer auth, and OpenBin User-Agent on the wire', async () => {
    const captured: Array<{ url: string; headers: Headers; body: unknown }> = [];
    const fakeFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
      captured.push({
        url,
        headers: new Headers(init?.headers as HeadersInit | undefined),
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
      });
      return new Response(
        JSON.stringify({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: 1,
          model: 'm-wire',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: 'OK' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const model = createSdkModel(
      {
        provider: 'opencode-go',
        apiKey: 'oc_sk_wire_test',
        model: 'm-wire',
        endpointUrl: 'https://ignored.example/v1',
        sessionId: 'ses_wire_test',
      },
      fakeFetch as unknown as typeof globalThis.fetch,
    );

    // Call the provider model directly so the higher-level AI SDK does not
    // replace the provider's User-Agent with its own request header.
    const providerModel = model as unknown as {
      doGenerate(options: { prompt: unknown[] }): Promise<{ content: unknown[] }>;
    };
    const result = await providerModel.doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'ping' }] }],
    });
    expect(result.content).toContainEqual({ type: 'text', text: 'OK' });
    expect(fakeFetch).toHaveBeenCalledTimes(1);

    const call = captured[0];
    expect(call.url).toBe(`${OPENCODE_GO_BASE_URL}/chat/completions`);
    expect(call.url.endsWith('/chat/completions')).toBe(true);
    expect(call.headers.get('x-opencode-session')).toBe('ses_wire_test');
    expect(call.headers.get('authorization')).toBe('Bearer oc_sk_wire_test');
    expect(call.headers.get('user-agent')?.startsWith(OPENCODE_GO_USER_AGENT)).toBe(true);
  });
});
