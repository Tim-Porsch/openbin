import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({
  apiFetch: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

import { ApiError, apiFetch } from '@/lib/api';
import { CaptureQrHint } from '../CaptureQrHint';

const mockApiFetch = vi.mocked(apiFetch);

type MessageHandler = ((event: MessageEvent<string | null>) => void) | null;

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: MessageHandler = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor(
    public url: URL,
    public options: WorkerOptions,
  ) {
    FakeWorker.instances.push(this);
  }

  emit(data: string | null) {
    this.onmessage?.(new MessageEvent('message', { data }));
  }
}

const drawImage = vi.fn();
const getImageData = vi.fn(
  () =>
    ({
      data: new Uint8ClampedArray(4),
      width: 1,
      height: 1,
    }) as unknown as ImageData,
);
const canvasContext = { drawImage, getImageData } as unknown as CanvasRenderingContext2D;
const originalGetContext = HTMLCanvasElement.prototype.getContext;

function makeVideo(overrides: Partial<HTMLVideoElement> = {}): HTMLVideoElement {
  return {
    readyState: 2,
    videoWidth: 640,
    videoHeight: 480,
    ...overrides,
  } as unknown as HTMLVideoElement;
}

function Probe() {
  const location = useLocation();
  const navigationType = useNavigationType();
  return <output data-testid="probe">{`${location.pathname}|${navigationType}`}</output>;
}

function renderHint({ enabled = true, video = makeVideo() } = {}) {
  const videoRef = { current: video };
  const result = render(
    <MemoryRouter initialEntries={['/capture']}>
      <CaptureQrHint videoRef={videoRef} enabled={enabled} />
      <Probe />
    </MemoryRouter>,
  );
  return { ...result, videoRef };
}

beforeEach(() => {
  FakeWorker.instances = [];
  vi.clearAllMocks();
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: vi.fn(() => canvasContext),
  });
});

afterEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: originalGetContext,
  });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('CaptureQrHint', () => {
  it('does not scan or render anything when disabled', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint({ enabled: false });

    expect(FakeWorker.instances).toHaveLength(0);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('ignores arbitrary URLs, limits scanning to ~3 fps, and never navigates automatically', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const { unmount } = renderHint();

    expect(FakeWorker.instances).toHaveLength(1);
    const worker = FakeWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(drawImage).toHaveBeenCalledTimes(1);

    act(() => worker.emit('https://example.com/random'));
    expect(screen.queryByRole('button')).toBeNull();

    act(() => vi.advanceTimersByTime(100));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(250));
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenCalledTimes(2);

    act(() => worker.emit('https://app.openbin.app/#/bin/ABC12345'));
    expect(screen.getByRole('button', { name: /QR-Code erkannt/ })).toBeTruthy();
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');
    expect(worker.terminate).not.toHaveBeenCalled();
    unmount();
  });

  it('opens a direct OpenBin URL with router replace only after tapping', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();

    act(() => FakeWorker.instances[0].emit('openbin://bin/ABC12345'));
    const hint = screen.getByRole('button', { name: /QR-Code erkannt/ });
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');

    fireEvent.click(hint);
    expect(screen.getByTestId('probe').textContent).toBe('/bin/ABC12345|REPLACE');
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it('resolves a compact token QR on tap and replaces the route', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    mockApiFetch.mockResolvedValue({ id: 'bin-12345' });
    renderHint();

    act(() => FakeWorker.instances[0].emit('HTTPS://OLD.EXAMPLE/OpenBin/Q/7KF9MX2BWP'));
    fireEvent.click(screen.getByRole('button', { name: /QR-Code erkannt/ }));

    await waitFor(() => {
      expect(screen.getByTestId('probe').textContent).toBe('/bin/bin-12345|REPLACE');
    });
    expect(mockApiFetch).toHaveBeenCalledWith('/api/bins/qr/7KF9MX2BWP');
  });

  it('handles token lookup errors in German and lets the user retry', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    mockApiFetch
      .mockRejectedValueOnce(new ApiError(410, 'Gone'))
      .mockResolvedValueOnce({ id: 'bin-12345' });
    renderHint();

    act(() => FakeWorker.instances[0].emit('https://app.openbin.app/Q/7KF9MX2BWP?from=print#label'));
    fireEvent.click(screen.getByRole('button', { name: /QR-Code erkannt/ }));

    await waitFor(() => {
      expect(screen.getByText(/Diese Kiste wurde gelöscht/)).toBeTruthy();
    });
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');

    fireEvent.click(screen.getByRole('button', { name: /gelöscht/ }));
    await waitFor(() => {
      expect(screen.getByTestId('probe').textContent).toBe('/bin/bin-12345|REPLACE');
    });
  });

  it('auto-dismisses a stale hint after ~3s and keeps scanning another QR', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const { unmount } = renderHint();
    const worker = FakeWorker.instances[0];

    act(() => worker.emit('openbin://bin/FIRST123'));
    expect(screen.getByRole('button', { name: /QR-Code erkannt/ })).toBeTruthy();

    act(() => vi.advanceTimersByTime(1000));
    // Seeing the same QR again must not keep the hint alive forever.
    act(() => worker.emit('openbin://bin/FIRST123'));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('button', { name: /QR-Code erkannt/ })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1100));
    expect(screen.queryByRole('button', { name: /QR-Code erkannt/ })).toBeNull();

    act(() => worker.emit('openbin://bin/SECOND12'));
    fireEvent.click(screen.getByRole('button', { name: /QR-Code erkannt/ }));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/SECOND12|REPLACE');
    unmount();
  });

  it('updates the hint when another QR appears without closing capture', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();
    const worker = FakeWorker.instances[0];

    act(() => worker.emit('openbin://bin/FIRST123'));
    expect(screen.getByRole('button', { name: /QR-Code erkannt/ })).toBeTruthy();
    act(() => worker.emit('openbin://bin/SECOND12'));
    fireEvent.click(screen.getByRole('button', { name: /QR-Code erkannt/ }));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/SECOND12|REPLACE');
  });

  it('dismisses the hint manually and can detect another QR', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();
    const worker = FakeWorker.instances[0];

    act(() => worker.emit('openbin://bin/FIRST123'));
    fireEvent.click(screen.getByRole('button', { name: 'Hinweis schließen' }));
    expect(screen.queryByRole('button', { name: /QR-Code erkannt/ })).toBeNull();

    // The dismissed QR stays hidden while the camera is still pointed at it.
    act(() => worker.emit('openbin://bin/FIRST123'));
    expect(screen.queryByRole('button', { name: /QR-Code erkannt/ })).toBeNull();

    act(() => worker.emit('openbin://bin/SECOND12'));
    fireEvent.click(screen.getByRole('button', { name: /QR-Code erkannt/ }));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/SECOND12|REPLACE');
  });

  it('uses w-max with wrapping so long labels fit on a 320px screen', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();

    act(() => FakeWorker.instances[0].emit('openbin://bin/ABC12345'));
    const hint = screen.getByRole('button', { name: /QR-Code erkannt/ });
    expect(hint.parentElement?.className).toContain('w-max');
    expect(hint.parentElement?.className).toContain('max-w-[calc(100vw-2rem)]');
    expect(hint.className).toContain('whitespace-normal');
    expect(hint.className).toContain('break-words');
    expect(hint.className).not.toContain('truncate');
  });

  it('terminates the worker and clears pending scans on unmount', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const { unmount } = renderHint();

    const worker = FakeWorker.instances[0];
    act(() => worker.emit(null));
    unmount();

    expect(worker.terminate).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
  });

  it('clears a detected hint when disabled again', () => {
    vi.stubGlobal('Worker', FakeWorker);
    const video = makeVideo();
    const { rerender, videoRef } = renderHint({ video });

    act(() => FakeWorker.instances[0].emit('https://app.openbin.app/bin/ABC12345'));
    expect(screen.getByRole('button', { name: /QR-Code erkannt/ })).toBeTruthy();

    rerender(
      <MemoryRouter initialEntries={['/capture']}>
        <CaptureQrHint videoRef={videoRef} enabled={false} />
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
