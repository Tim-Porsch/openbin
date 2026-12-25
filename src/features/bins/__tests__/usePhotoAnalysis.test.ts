import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSuggestions } from '@/types';

const mocks = vi.hoisted(() => ({
  analyzeStream: vi.fn(),
  reanalyzeStream: vi.fn(),
  analyzeClear: vi.fn(),
  reanalyzeClear: vi.fn(),
  analyzeCancel: vi.fn(),
  reanalyzeCancel: vi.fn(),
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
    compressPhotosForAi: vi.fn(async (files: File[]) => files),
  };
});

import { usePhotoAnalysis } from '../usePhotoAnalysis';

function renderAnalysis(aiConfigured = true) {
  return renderHook(() =>
    usePhotoAnalysis({
      locationId: 'loc-1',
      aiConfigured,
      onApplyDirect: mocks.onApplyDirect,
      onAiSetupNeeded: mocks.onAiSetupNeeded,
    }),
  );
}

function addPhoto({ result }: ReturnType<typeof renderAnalysis>) {
  const file = new File(['img'], 'bin.jpg', { type: 'image/jpeg' });
  act(() => {
    result.current.addPhotosFromFiles([file]);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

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
