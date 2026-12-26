import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordingHandle } from '@/lib/audioRecorder';

const mocks = vi.hoisted(() => ({
  showToast: vi.fn(),
  startRecording: vi.fn(),
  apiFetch: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ showToast: mocks.showToast, updateToast: vi.fn() }),
}));

vi.mock('@/lib/audioRecorder', () => ({
  startRecording: mocks.startRecording,
}));

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, message: string, code?: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
    }
  }
  return { apiFetch: mocks.apiFetch, ApiError };
});

vi.mock('@/lib/eventBus', () => ({
  Events: { PLAN: 'plan' },
  notify: mocks.notify,
}));

import { useTranscription } from '../useTranscription';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeHandle(blob = new Blob([new Uint8Array(1200)], { type: 'audio/webm' })) {
  return {
    stop: vi.fn().mockResolvedValue(blob),
    cancel: vi.fn(),
    stream: {} as MediaStream,
  } satisfies RecordingHandle;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useTranscription', () => {
  it('is busy while microphone permission is pending and cancels stale grants', async () => {
    const pending = deferred<RecordingHandle>();
    const handle = makeHandle();
    mocks.startRecording.mockReturnValue(pending.promise);
    const onTranscribed = vi.fn();
    const { result } = renderHook(() => useTranscription({ onTranscribed }));

    expect(result.current.isBusy).toBe(false);

    let startPromise!: Promise<void>;
    act(() => {
      startPromise = result.current.start();
    });
    expect(result.current.isRequesting).toBe(true);
    expect(result.current.isBusy).toBe(true);

    // A second start while permission is pending is ignored.
    act(() => {
      void result.current.start();
    });
    expect(mocks.startRecording).toHaveBeenCalledTimes(1);

    const signal = mocks.startRecording.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);

    act(() => {
      result.current.cancel();
    });
    expect(signal.aborted).toBe(true);
    expect(result.current.isBusy).toBe(false);
    expect(result.current.isRequesting).toBe(false);

    await act(async () => {
      pending.resolve(handle);
      await startPromise;
    });

    expect(handle.cancel).toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
    expect(result.current.isBusy).toBe(false);
    expect(onTranscribed).not.toHaveBeenCalled();
  });

  it('reports permission failures through error and toast, then returns to idle', async () => {
    mocks.startRecording.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    const { result } = renderHook(() => useTranscription({ onTranscribed: vi.fn() }));

    await act(async () => {
      await result.current.start();
    });

    expect(result.current.state).toBe('idle');
    expect(result.current.isBusy).toBe(false);
    expect(result.current.error).toMatch(/verweigert/i);
    expect(mocks.showToast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'error', message: expect.stringMatching(/verweigert/i) }),
    );
  });

  it('records, transcribes, notifies plan usage, and returns trimmed text', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    const pendingFetch = deferred<{ text: string }>();
    mocks.apiFetch.mockReturnValue(pendingFetch.promise);
    const onTranscribed = vi.fn();
    const { result } = renderHook(() => useTranscription({ onTranscribed }));

    await act(async () => {
      await result.current.start();
    });
    expect(result.current.state).toBe('recording');
    expect(result.current.isBusy).toBe(true);

    act(() => {
      result.current.stop();
    });
    expect(result.current.state).toBe('transcribing');
    expect(result.current.isBusy).toBe(true);

    await waitFor(() => {
      expect(mocks.apiFetch).toHaveBeenCalledWith(
        '/api/ai/transcribe',
        expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) }),
      );
    });

    await act(async () => {
      pendingFetch.resolve({ text: '  hello world  ' });
    });

    await waitFor(() => {
      expect(result.current.state).toBe('idle');
    });
    expect(onTranscribed).toHaveBeenCalledWith('hello world');
    expect(mocks.notify).toHaveBeenCalledWith('plan');
    expect(result.current.isBusy).toBe(false);
  });

  it('cancels an in-flight transcription and ignores its late result', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    const pendingFetch = deferred<{ text: string }>();
    mocks.apiFetch.mockReturnValue(pendingFetch.promise);
    const onTranscribed = vi.fn();
    const { result } = renderHook(() => useTranscription({ onTranscribed }));

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      result.current.stop();
    });
    await waitFor(() => {
      expect(mocks.apiFetch).toHaveBeenCalled();
    });
    const options = mocks.apiFetch.mock.calls[0][1] as { signal: AbortSignal };

    act(() => {
      result.current.cancel();
    });
    expect(options.signal.aborted).toBe(true);
    expect(result.current.state).toBe('idle');
    expect(result.current.isBusy).toBe(false);

    await act(async () => {
      pendingFetch.resolve({ text: 'late transcript' });
      await Promise.resolve();
    });

    expect(onTranscribed).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('does not upload or emit a transcript when cancelled while stopping', async () => {
    const stopDeferred = deferred<Blob>();
    const handle: RecordingHandle = {
      stop: vi.fn(() => stopDeferred.promise),
      cancel: vi.fn(),
      stream: {} as MediaStream,
    };
    mocks.startRecording.mockResolvedValue(handle);
    const onTranscribed = vi.fn();
    const { result } = renderHook(() => useTranscription({ onTranscribed }));

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      result.current.stop();
    });
    expect(result.current.state).toBe('transcribing');

    act(() => {
      result.current.cancel();
    });
    expect(handle.cancel).toHaveBeenCalled();
    expect(result.current.state).toBe('idle');

    await act(async () => {
      stopDeferred.resolve(new Blob([new Uint8Array(1200)], { type: 'audio/webm' }));
      await Promise.resolve();
    });

    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(onTranscribed).not.toHaveBeenCalled();
    expect(result.current.isBusy).toBe(false);
  });

  it('aborts pending permission and cancels a late handle on unmount', async () => {
    const pending = deferred<RecordingHandle>();
    mocks.startRecording.mockReturnValue(pending.promise);
    const { result, unmount } = renderHook(() => useTranscription({ onTranscribed: vi.fn() }));

    act(() => {
      void result.current.start();
    });
    const signal = mocks.startRecording.mock.calls[0][1] as AbortSignal;

    unmount();
    expect(signal.aborted).toBe(true);

    const handle = makeHandle();
    await act(async () => {
      pending.resolve(handle);
      await Promise.resolve();
    });
    expect(handle.cancel).toHaveBeenCalled();
  });

  it('shows a retry toast on transcription failure', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    mocks.apiFetch.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useTranscription({ onTranscribed: vi.fn() }));

    await act(async () => {
      await result.current.start();
    });
    act(() => {
      result.current.stop();
    });

    await waitFor(() => {
      expect(result.current.state).toBe('idle');
      expect(result.current.error).toBe('Transkription fehlgeschlagen. Versuch es noch einmal.');
    });
    expect(result.current.isBusy).toBe(false);
    expect(mocks.showToast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variant: 'error',
        action: expect.objectContaining({ label: 'Erneut versuchen' }),
      }),
    );
  });
});
