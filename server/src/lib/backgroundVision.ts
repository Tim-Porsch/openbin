import type { UserContent } from 'ai';
import { mapSdkError, toSafeAiMessage } from './aiErrors.js';
import { resizeImageForAi } from './aiImageResize.js';
import { loadPhotosForAnalysis } from './aiPhotoLoader.js';
import {
  buildAnalysisUserText,
  buildSystemPrompt,
  IMAGE_TOKENS_MULTI,
  IMAGE_TOKENS_SINGLE,
} from './aiProviders.js';
import { AiSuggestionsSchema } from './aiSchemas.js';
import { streamAiToWriter } from './aiStream.js';
import { resolveUserModel } from './aiStreamHandler.js';
import { config } from './config.js';
import { getCachedOpenCodeGoModel } from './opencodeGo.js';
import { stripUnicodeControl } from './validation.js';

const MAX_ITEMS = 500;
const MAX_ITEM_NAME_LENGTH = 500;
const MAX_ITEM_QUANTITY = 10000;
const MAX_BIN_NAME_LENGTH = 255;

export interface AnalyzeStoredBinResult {
  name: string;
  items: Array<{ name: string; quantity: number | null }>;
}

interface RetryableError extends Error {
  retryable?: true;
}

interface StreamErrorEvent {
  code?: string;
  message?: string;
}

/** Build an Error and only attach `retryable` when the failure is transient. */
function analysisError(message: string, retryable = false): Error {
  const err: RetryableError = new Error(message);
  if (retryable) err.retryable = true;
  return err;
}

function abortError(): Error {
  return analysisError('AI analysis aborted');
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortError();
}

function normalizeQuantity(quantity: unknown): number | null {
  return typeof quantity === 'number' &&
    Number.isFinite(quantity) &&
    Number.isInteger(quantity) &&
    quantity >= 1 &&
    quantity <= MAX_ITEM_QUANTITY
    ? quantity
    : null;
}

function normalizeResult(raw: unknown): AnalyzeStoredBinResult {
  const parsed = AiSuggestionsSchema.safeParse(raw);
  if (!parsed.success) throw analysisError('AI response did not match the expected format');

  const items: AnalyzeStoredBinResult['items'] = [];
  for (const item of parsed.data.items) {
    if (items.length >= MAX_ITEMS) break;
    const name = stripUnicodeControl(item.name).trim().slice(0, MAX_ITEM_NAME_LENGTH);
    if (!name) continue;
    items.push({ name, quantity: normalizeQuantity(item.quantity) });
  }

  return {
    name: stripUnicodeControl(parsed.data.name).trim().slice(0, MAX_BIN_NAME_LENGTH),
    items,
  };
}

function buildMockResult(): AnalyzeStoredBinResult {
  return {
    name: `Test Bin ${Date.now().toString(36).slice(-4).toUpperCase()}`,
    items: ['Screwdriver', 'Wrench set', 'Duct tape', 'Cable ties'].map((name) => ({
      name,
      quantity: null,
    })),
  };
}

/** Classify provider/network failures that are worth retrying. */
function isTransientFailure(code: string | undefined, message: string | undefined): boolean {
  if (code === 'RATE_LIMITED' || code === 'NETWORK_ERROR') return true;
  if (code && code !== 'PROVIDER_ERROR') return false;

  const statusMatch = message ? /Provider returned (\d{3})/.exec(message) : null;
  if (statusMatch) {
    const status = Number(statusMatch[1]);
    return status >= 500 || status === 408 || status === 425;
  }

  return Boolean(
    message &&
      /rate.?limit|too many requests|network|fetch failed|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|socket|timed? out|timeout|temporar|unavailable/i.test(
        message,
      ),
  );
}

function redactForwardedMessage(message: string, secret?: string): string {
  if (!secret || secret.length < 4 || !message.includes(secret)) return message;
  return message.split(secret).join('[redacted]');
}

function streamFailure(
  error: StreamErrorEvent | null,
  callerSignal: AbortSignal,
  timeoutSignal: AbortSignal,
  apiKey?: string,
): Error {
  if (callerSignal.aborted) return abortError();
  if (timeoutSignal.aborted) return analysisError('AI provider request timed out', true);
  const message = redactForwardedMessage(error?.message || 'AI analysis failed', apiKey);
  return analysisError(message, isTransientFailure(error?.code, message));
}

function thrownFailure(
  err: unknown,
  callerSignal: AbortSignal,
  timeoutSignal: AbortSignal,
  apiKey?: string,
): Error {
  if (callerSignal.aborted) return abortError();
  if (timeoutSignal.aborted) return analysisError('AI provider request timed out', true);
  const mapped = mapSdkError(err);
  const message = redactForwardedMessage(toSafeAiMessage(mapped) || 'AI analysis failed', apiKey);
  return analysisError(message, isTransientFailure(mapped.code, message));
}

function parseResultText(text: string): AnalyzeStoredBinResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw analysisError('AI response was not valid JSON');
  }
  return normalizeResult(raw);
}

/**
 * Analyze stored bin photos in the background using the same vision model
 * resolution, prompts, schema, image resizing, and provider options as the
 * interactive analysis stream.
 *
 * The caller is responsible for permissions, credits, persistence, and
 * validating that all photos exist before enqueueing the job.
 */
export async function analyzeStoredBin(
  userId: string,
  photoIds: string[],
  userText: string,
  signal: AbortSignal,
): Promise<AnalyzeStoredBinResult> {
  throwIfAborted(signal);

  if (config.aiMock) {
    return buildMockResult();
  }

  if (photoIds.length === 0) {
    throw analysisError('At least one photo is required');
  }

  const loaded = await loadPhotosForAnalysis(photoIds, userId);
  if (!loaded) {
    throw analysisError('Photo not found or access denied');
  }
  throwIfAborted(signal);

  const { settings, model, config: taskConfig } = await resolveUserModel(userId, 'analysis');
  throwIfAborted(signal);

  if (loaded.images.length > 0 && taskConfig?.provider === 'opencode-go') {
    const cachedModel = getCachedOpenCodeGoModel(taskConfig.model);
    if (cachedModel && cachedModel.vision === false) {
      throw analysisError(
        'Selected OpenCode Go model does not support image analysis. Choose a vision-capable model in AI settings.',
      );
    }
  }

  const resized = await Promise.all(
    loaded.images.map((img) => resizeImageForAi(img.buffer, img.mimeType)),
  );
  throwIfAborted(signal);

  const imageParts = resized.map((img) => ({
    type: 'image' as const,
    image: img.buffer,
    mimeType: img.mimeType,
  }));
  const userContent: UserContent = [
    ...imageParts,
    { type: 'text' as const, text: buildAnalysisUserText(loaded.images.length, { userText }) },
  ];

  const timeoutSignal = AbortSignal.timeout((settings.request_timeout ?? 300) * 1000);
  const abortSignal = AbortSignal.any([signal, timeoutSignal]);
  let streamError: StreamErrorEvent | null = null;

  let finalText: string | null;
  try {
    finalText = await streamAiToWriter(
      (event) => {
        if ((event as { type?: string }).type === 'error') {
          streamError = event as StreamErrorEvent;
        }
      },
      model,
      {
        system: buildSystemPrompt(settings.custom_prompt, false),
        userContent,
        schema: AiSuggestionsSchema,
        maxTokens: loaded.images.length > 1 ? IMAGE_TOKENS_MULTI : IMAGE_TOKENS_SINGLE,
        temperature: settings.temperature ?? 0.3,
        topP: settings.top_p ?? undefined,
        abortSignal,
      },
    );
  } catch (err) {
    throw thrownFailure(err, signal, timeoutSignal, taskConfig.apiKey);
  }

  if (!finalText) {
    throw streamFailure(streamError, signal, timeoutSignal, taskConfig.apiKey);
  }

  throwIfAborted(signal);
  return parseResultText(finalText);
}
