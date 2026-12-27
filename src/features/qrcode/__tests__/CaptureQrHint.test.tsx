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
vi.mock('@/lib/utils', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/utils')>(),
  haptic: vi.fn(),
}));

import { ApiError, apiFetch } from '@/lib/api';
import { haptic } from '@/lib/utils';
import { CaptureQrHint } from '../CaptureQrHint';

const mockApiFetch = vi.mocked(apiFetch);

function square(x: number, y: number, side: number) {
  return [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }];
}

type WorkerResult = { text: string; corners?: ReturnType<typeof square>; approximate?: true } | null;

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<WorkerResult>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor(
    public url: URL,
    public options: WorkerOptions,
  ) {
    FakeWorker.instances.push(this);
  }

  emit(text: string | null, corners: ReturnType<typeof square> | null = square(160, 160, 80)) {
    const data = text === null ? null : corners ? { text, corners } : { text };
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

function makeVideo(videoWidth = 640, videoHeight = 480, width = videoWidth, height = videoHeight) {
  const video = document.createElement('video');
  Object.defineProperties(video, {
    readyState: { value: 2 },
    videoWidth: { value: videoWidth },
    videoHeight: { value: videoHeight },
  });
  vi.spyOn(video, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
  return video;
}

function polygon(button: HTMLElement) {
  const element = button.querySelector('polygon');
  if (!element) throw new Error('Missing QR hit area');
  return element;
}

function projectedPoints(button: HTMLElement) {
  return polygon(button).getAttribute('points')?.split(/[ ,]/).map(Number);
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
    const pixels = getImageData.mock.results[0].value;
    expect(worker.postMessage).toHaveBeenCalledWith({ frame: pixels, locate: true }, [pixels.data.buffer]);
    expect(drawImage).toHaveBeenCalledTimes(1);

    act(() => worker.emit('https://example.com/random'));
    expect(screen.queryByRole('button')).toBeNull();

    act(() => vi.advanceTimersByTime(100));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(250));
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenCalledTimes(2);

    act(() => worker.emit('https://app.openbin.app/#/bin/ABC12345'));
    expect(screen.getByRole('button', { name: 'Kiste öffnen' })).toBeTruthy();
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');
    expect(worker.terminate).not.toHaveBeenCalled();
    unmount();
  });

  it('opens a direct OpenBin URL with router replace only after tapping', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();

    act(() => FakeWorker.instances[0].emit('openbin://bin/ABC12345'));
    const hint = screen.getByRole('button', { name: 'Kiste öffnen' });
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');

    expect(hint.classList.contains('pointer-events-none')).toBe(true);
    expect(polygon(hint).classList.contains('pointer-events-auto')).toBe(true);
    fireEvent.click(polygon(hint));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/ABC12345|REPLACE');
    expect(mockApiFetch).not.toHaveBeenCalled();
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('resolves a compact token QR on tap and replaces the route', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    mockApiFetch.mockResolvedValue({ id: 'bin-12345' });
    renderHint();

    act(() => FakeWorker.instances[0].emit('HTTPS://OLD.EXAMPLE/OpenBin/Q/7KF9MX2BWP'));
    fireEvent.click(screen.getByText('Kiste öffnen'));

    await waitFor(() => {
      expect(screen.getByTestId('probe').textContent).toBe('/bin/bin-12345|REPLACE');
    });
    expect(mockApiFetch).toHaveBeenCalledWith('/api/bins/qr/7KF9MX2BWP');
  });

  it('does not offer an approximate label hidden by the preview crop', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint({ video: makeVideo(640, 480, 240, 480) });
    const data = { text: 'openbin://bin/CURVED12', approximate: true, corners: square(10, 10, 60) };
    act(() => FakeWorker.instances[0].onmessage?.({ data } as MessageEvent<WorkerResult>));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps a curved-label recovery tappable when exact corners are unavailable', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();

    act(() => FakeWorker.instances[0].emit('openbin://bin/CURVED12', null));
    const hint = screen.getByRole('button', { name: 'Kiste öffnen' });
    expect(hint.querySelector('polygon')).toBeNull();
    const label = hint.querySelector('[data-fallback="true"]');
    expect(label?.textContent).toContain('Kiste öffnen');
    fireEvent.click(label!);
    expect(screen.getByTestId('probe').textContent).toBe('/bin/CURVED12|REPLACE');
  });

  it('handles token lookup errors in German and lets the user retry', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    mockApiFetch
      .mockRejectedValueOnce(new ApiError(410, 'Gone'))
      .mockResolvedValueOnce({ id: 'bin-12345' });
    renderHint();

    act(() => FakeWorker.instances[0].emit('https://app.openbin.app/Q/7KF9MX2BWP?from=print#label'));
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));

    await waitFor(() => {
      expect(screen.getByText(/Diese Kiste wurde gelöscht/)).toBeTruthy();
    });
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');

    fireEvent.click(screen.getByRole('button', { name: /gelöscht/ }));
    await waitFor(() => {
      expect(screen.getByTestId('probe').textContent).toBe('/bin/bin-12345|REPLACE');
    });
  });

  it('keeps the same hint across missed passes, then fades it when the code is lost', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    const { unmount } = renderHint();
    const worker = FakeWorker.instances[0];

    act(() => worker.emit('openbin://bin/FIRST123'));
    const hint = screen.getByRole('button', { name: 'Kiste öffnen' });
    act(() => vi.advanceTimersByTime(334));
    act(() => worker.emit(null));
    act(() => vi.advanceTimersByTime(334));
    expect(screen.getByRole('button', { name: 'Kiste öffnen' })).toBe(hint);
    act(() => worker.emit('openbin://bin/FIRST123'));
    expect(haptic).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1050));
    expect(screen.getByRole('button', { name: 'Kiste öffnen' })).toBe(hint);
    act(() => vi.advanceTimersByTime(300));
    expect(hint.classList.contains('opacity-0')).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => vi.advanceTimersByTime(160));
    expect(hint.isConnected).toBe(false);

    act(() => worker.emit('openbin://bin/SECOND12'));
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/SECOND12|REPLACE');
    unmount();
  });

  it('updates the hint when another QR appears without closing capture', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    renderHint();
    const worker = FakeWorker.instances[0];

    act(() => worker.emit('openbin://bin/FIRST123'));
    expect(screen.getByRole('button', { name: 'Kiste öffnen' })).toBeTruthy();
    act(() => vi.advanceTimersByTime(334));
    act(() => worker.emit('openbin://bin/SECOND12'));
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    expect(screen.getByTestId('probe').textContent).toBe('/bin/SECOND12|REPLACE');
  });

  it('projects all three scan passes into the portrait preview and follows a moving code', () => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', FakeWorker);
    renderHint({ video: makeVideo(1920, 1080, 360, 640) });
    const worker = FakeWorker.instances[0];

    // Pass 0: full frame downscaled to 1280 wide.
    act(() => worker.emit('openbin://bin/FIRST123', square(600, 320, 80)));
    const hint = screen.getByRole('button', { name: 'Kiste öffnen' });
    const fullPoints = projectedPoints(hint);
    expect(fullPoints?.[0]).toBeCloseTo(144.44);
    expect(fullPoints?.[1]).toBeCloseTo(284.44);

    // Pass 1: center crop at native pixel density.
    act(() => vi.advanceTimersByTime(334));
    act(() => worker.emit('openbin://bin/FIRST123', square(300, 300, 120)));
    expect(projectedPoints(hint)).toEqual(fullPoints);

    // Pass 2: full frame at an extra 0.8 pixel scale.
    act(() => vi.advanceTimersByTime(334));
    act(() => worker.emit('openbin://bin/FIRST123', square(512, 256, 64)));
    expect(projectedPoints(hint)?.[0]).toBeCloseTo(180);
    expect(hint.querySelectorAll('.capture-qr-hint__corner')).toHaveLength(4);
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('does not highlight a code cut off by the object-cover crop', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderHint({ video: makeVideo(1920, 1080, 360, 640) });

    act(() => FakeWorker.instances[0].emit('openbin://bin/ABC12345', square(400, 320, 80)));
    expect(screen.queryByRole('button')).toBeNull();
    expect(haptic).not.toHaveBeenCalled();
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

  it('clears the hint and ignores a pending token lookup when disabled again', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const video = makeVideo();
    const { rerender, videoRef } = renderHint({ video });
    let resolveLookup: (value: { id: string }) => void = () => {};
    mockApiFetch.mockReturnValueOnce(new Promise((resolve) => {
      resolveLookup = resolve;
    }));

    const worker = FakeWorker.instances[0];
    act(() => worker.emit('https://app.openbin.app/Q/7KF9MX2BWP'));
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    expect(screen.getByRole('button', { name: 'Kiste wird geöffnet…' })).toBeTruthy();

    rerender(
      <MemoryRouter initialEntries={['/capture']}>
        <CaptureQrHint videoRef={videoRef} enabled={false} />
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    await act(async () => resolveLookup({ id: 'bin-12345' }));
    expect(screen.getByTestId('probe').textContent).toBe('/capture|POP');
  });
});
