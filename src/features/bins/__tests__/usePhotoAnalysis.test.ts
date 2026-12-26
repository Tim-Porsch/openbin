import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSuggestions } from '@/types';

const mocks = vi.hoisted(() => ({
  analyzeStream: vi.fn(),
  reanalyzeStream: vi.fn(),
  analyzeClear: vi.fn(),
  reanalyzeClear: vi.fn(),
  analyzeCancel: vi.fn(),
  reanalyzeCancel: vi.fn(),
  compressPhotosForAi: vi.fn(async (files: File[]) => files),
  onAiSetupNeeded: vi.fn(),
  onApplyDirect: vi.fn(),
}));

vi.mock('@/features/ai/useAiStream', () => ({
  useAiStream: (endpoint: string) => {
    const isAnalyze = endpoint.includes('/analyze-image/');
    return {
      result: null,
      isStreaming: false,
      error: null,
      partialText: '',
      retryCount: 0,
      stream: isAnalyze ? mocks.analyzeStream : mocks.reanalyzeStream,
      cancel: isAnalyze ? mocks.analyzeCancel : mocks.reanalyzeCancel,
      clear: isAnalyze ? mocks.analyzeClear : mocks.reanalyzeClear,
    };
  },
}));

vi.mock('@/features/photos/aiPhotoFormData', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/photos/aiPhotoFormData')>();
  return {
    ...actual,
    compressPhotosForAi: mocks.compressPhotosForAi,
  };
});

import { usePhotoAnalysis } from '../usePhotoAnalysis';

function renderAnalysis(aiConfigured = true, strict = false) {
  const wrapper = strict ? StrictMode : undefined;
  return renderHook(
    () =>
      usePhotoAnalysis({
        locationId: 'loc-1',
        aiConfigured,
        onApplyDirect: mocks.onApplyDirect,
        onAiSetupNeeded: mocks.onAiSetupNeeded,
      }),
    { wrapper },
  );
}

function addPhoto({ result }: ReturnType<typeof renderAnalysis>) {
  const file = new File(['img'], 'bin.jpg', { type: 'image/jpeg' });
  act(() => {
    result.current.addPhotosFromFiles([file]);
  });
}

let urlCounter = 0;
let createdUrls: string[] = [];
let revokedUrls: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  urlCounter = 0;
  createdUrls = [];
  revokedUrls = [];
  mocks.compressPhotosForAi.mockImplementation(async (files: File[]) => files);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    urlCounter += 1;
    const url = `blob:test-${urlCounter}`;
    createdUrls.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => {
    revokedUrls.push(url);
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('usePhotoAnalysis context forwarding', () => {
  it('sends userText and currentItems to the analyze endpoint', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const aiResult: AiSuggestions = { name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] };
    mocks.analyzeStream.mockResolvedValue(aiResult);

    await act(async () => {
      await rendered.result.current.handleAnalyze({
        userText: '  two hammers  ',
        currentItems: [{ name: 'Nails', quantity: null }],
      });
    });

    expect(mocks.analyzeStream).toHaveBeenCalledTimes(1);
    const formData = mocks.analyzeStream.mock.calls[0][0] as FormData;
    expect(formData).toBeInstanceOf(FormData);
    expect(formData.get('userText')).toBe('two hammers');
    expect(formData.get('currentItems')).toBe(JSON.stringify([{ name: 'Nails', quantity: null }]));
    expect(mocks.onApplyDirect).toHaveBeenCalledWith(aiResult);
  });

  it('sends previousResult plus userText and currentItems to the reanalyze endpoint', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const previousResult: AiSuggestions = { name: 'Tools', items: [{ name: 'Hammer', quantity: 1 }] };
    const updated: AiSuggestions = { name: 'Garage tools', items: [{ name: 'Hammer', quantity: 2 }] };
    mocks.reanalyzeStream.mockResolvedValue(updated);

    await act(async () => {
      await rendered.result.current.handleReanalyze(previousResult, {
        userText: 'Actually two hammers',
        currentItems: [{ name: 'Hammer', quantity: 1 }],
      });
    });

    expect(mocks.reanalyzeStream).toHaveBeenCalledTimes(1);
    const formData = mocks.reanalyzeStream.mock.calls[0][0] as FormData;
    expect(formData.get('previousResult')).toBe(JSON.stringify(previousResult));
    expect(formData.get('userText')).toBe('Actually two hammers');
    expect(formData.get('currentItems')).toBe(JSON.stringify([{ name: 'Hammer', quantity: 1 }]));
    expect(mocks.onApplyDirect).toHaveBeenCalledWith(updated);
  });

  it('still works with no context argument', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    mocks.analyzeStream.mockResolvedValue({ name: 'Tools', items: [] });

    await act(async () => {
      await rendered.result.current.handleAnalyze();
    });

    const formData = mocks.analyzeStream.mock.calls[0][0] as FormData;
    expect(formData.get('userText')).toBeNull();
    expect(formData.get('currentItems')).toBeNull();
  });

  it('asks for AI setup instead of calling the stream when not configured', async () => {
    const rendered = renderAnalysis(false);
    addPhoto(rendered);

    await act(async () => {
      await rendered.result.current.handleAnalyze({ userText: 'text' });
    });

    expect(mocks.onAiSetupNeeded).toHaveBeenCalledTimes(1);
    expect(mocks.analyzeStream).not.toHaveBeenCalled();
  });
});

describe('usePhotoAnalysis photo lifecycle', () => {
  it('does not revoke retained previews when photos change, only removed ones', () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    act(() => {
      rendered.result.current.addPhotosFromFiles([
        new File(['img2'], 'second.jpg', { type: 'image/jpeg' }),
      ]);
    });
    expect(rendered.result.current.photoPreviews).toEqual(['blob:test-1', 'blob:test-2']);
    expect(revokedUrls).toEqual([]);

    act(() => {
      rendered.result.current.handleRemovePhoto(0);
    });
    expect(rendered.result.current.photoPreviews).toEqual(['blob:test-2']);
    expect(revokedUrls).toEqual(['blob:test-1']);
  });

  it('revokes all previews on clear and unmount', () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    act(() => {
      rendered.result.current.clearPhotos();
    });
    expect(rendered.result.current.photoPreviews).toEqual([]);
    expect(revokedUrls).toEqual(['blob:test-1']);

    addPhoto(rendered);
    rendered.unmount();
    expect(revokedUrls).toEqual(['blob:test-1', 'blob:test-2']);
  });

  it('adds photos once per call under StrictMode without duplicating previews', () => {
    const rendered = renderAnalysis(true, true);
    addPhoto(rendered);
    expect(rendered.result.current.photos).toHaveLength(1);
    expect(rendered.result.current.photoPreviews).toEqual(['blob:test-1']);
    expect(createdUrls).toEqual(['blob:test-1']);
  });

  it('guards against double starts during compression', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const compression = deferred<File[]>();
    mocks.compressPhotosForAi.mockReturnValueOnce(compression.promise);
    mocks.analyzeStream.mockResolvedValue(null);

    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = rendered.result.current.handleAnalyze();
      second = rendered.result.current.handleReanalyze({ name: 'Old', items: [] });
    });
    expect(rendered.result.current.analyzing).toBe(true);
    expect(mocks.compressPhotosForAi).toHaveBeenCalledTimes(1);

    await act(async () => {
      compression.resolve([new File(['img'], 'bin.jpg', { type: 'image/jpeg' })]);
      await Promise.all([first, second]);
    });

    expect(mocks.analyzeStream).toHaveBeenCalledTimes(1);
    expect(mocks.reanalyzeStream).not.toHaveBeenCalled();
  });

  it('ignores compression results after photos change', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const compression = deferred<File[]>();
    mocks.compressPhotosForAi.mockReturnValueOnce(compression.promise);

    let pending!: Promise<void>;
    act(() => {
      pending = rendered.result.current.handleAnalyze();
    });
    act(() => {
      rendered.result.current.clearPhotos();
    });
    await act(async () => {
      compression.resolve([new File(['img'], 'bin.jpg', { type: 'image/jpeg' })]);
      await pending;
    });

    expect(mocks.analyzeStream).not.toHaveBeenCalled();
    expect(mocks.onApplyDirect).not.toHaveBeenCalled();
  });

  it('ignores compression results after cancel during compression', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const compression = deferred<File[]>();
    mocks.compressPhotosForAi.mockReturnValueOnce(compression.promise);

    let pending!: Promise<void>;
    act(() => {
      pending = rendered.result.current.handleAnalyze();
    });
    act(() => {
      rendered.result.current.cancelAnalyze();
    });
    await act(async () => {
      compression.resolve([new File(['img'], 'bin.jpg', { type: 'image/jpeg' })]);
      await pending;
    });

    expect(mocks.analyzeStream).not.toHaveBeenCalled();
    expect(rendered.result.current.analyzing).toBe(false);
  });

  it('discards stale stream results when files change while streaming', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    const stream = deferred<AiSuggestions>();
    mocks.analyzeStream.mockReturnValueOnce(stream.promise);
    const result: AiSuggestions = { name: 'Tools', items: [{ name: 'Hammer', quantity: 1 }] };

    let pending!: Promise<void>;
    act(() => {
      pending = rendered.result.current.handleAnalyze();
    });
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      rendered.result.current.addPhotosFromFiles([
        new File(['other'], 'other.jpg', { type: 'image/jpeg' }),
      ]);
    });
    await act(async () => {
      stream.resolve(result);
      await pending;
    });

    expect(mocks.analyzeCancel).toHaveBeenCalled();
    expect(mocks.onApplyDirect).not.toHaveBeenCalled();
  });

  it('exposes compression errors and allows retrying', async () => {
    const rendered = renderAnalysis();
    addPhoto(rendered);
    mocks.compressPhotosForAi.mockRejectedValueOnce(new Error('Compression failed'));

    await act(async () => {
      await rendered.result.current.handleAnalyze();
    });

    expect(rendered.result.current.analyzeError).toBe('Compression failed');
    expect(rendered.result.current.analyzing).toBe(false);

    mocks.analyzeStream.mockResolvedValue({ name: 'Tools', items: [] });
    await act(async () => {
      await rendered.result.current.handleAnalyze();
    });
    expect(rendered.result.current.analyzeError).toBeNull();
    expect(mocks.analyzeStream).toHaveBeenCalledTimes(1);
  });
});
