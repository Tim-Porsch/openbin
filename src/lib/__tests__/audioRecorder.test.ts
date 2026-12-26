import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startRecording } from '../audioRecorder';

class FakeTrack {
  stop = vi.fn();
}

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = vi.fn(() => true);

  state: 'inactive' | 'recording' = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(
    public stream: MediaStream,
    public options?: MediaRecorderOptions,
  ) {
    FakeRecorder.instances.push(this);
  }

  start = vi.fn(() => {
    this.state = 'recording';
  });

  stop = vi.fn(() => {
    this.state = 'inactive';
    const chunk = new Blob([new Uint8Array(1200)], { type: 'audio/webm' });
    queueMicrotask(() => {
      this.ondataavailable?.({ data: chunk });
      this.onstop?.();
    });
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const getUserMedia = vi.fn();
let tracks: FakeTrack[];

beforeEach(() => {
  vi.clearAllMocks();
  FakeRecorder.instances = [];
  tracks = [new FakeTrack()];
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  getUserMedia.mockResolvedValue({
    getTracks: () => tracks,
  } as unknown as MediaStream);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('audioRecorder', () => {
  it('stops a recording, includes the final chunk, and releases tracks', async () => {
    const handle = await startRecording();

    const blob = await handle.stop();

    expect(blob.size).toBe(1200);
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(FakeRecorder.instances[0].stop).toHaveBeenCalled();
  });

  it('cancel releases tracks and stops an active recorder', async () => {
    const handle = await startRecording();

    handle.cancel();

    expect(tracks[0].stop).toHaveBeenCalled();
    expect(FakeRecorder.instances[0].stop).toHaveBeenCalled();
  });

  it('auto-stop resolves stop() with the final recorded chunk', async () => {
    vi.useFakeTimers();
    let stopPromise!: Promise<Blob>;
    const onAutoStop = vi.fn();
    const handle = await startRecording(() => {
      onAutoStop();
      stopPromise = handle.stop();
    });

    vi.advanceTimersByTime(120_000);

    expect(onAutoStop).toHaveBeenCalledTimes(1);
    const blob = await stopPromise;
    expect(blob.size).toBe(1200);
    expect(tracks[0].stop).toHaveBeenCalled();
  });

  it('releases the stream if permission resolves after abort', async () => {
    const pending = deferred<MediaStream>();
    getUserMedia.mockReturnValue(pending.promise);
    const controller = new AbortController();

    const promise = startRecording(undefined, controller.signal);
    controller.abort();
    pending.resolve({ getTracks: () => tracks } as unknown as MediaStream);

    await expect(promise).rejects.toThrow(/cancelled/i);
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(FakeRecorder.instances).toHaveLength(0);
  });
});
