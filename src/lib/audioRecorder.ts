const MAX_DURATION_MS = 2 * 60 * 1000; // 2 minutes

export interface RecordingHandle {
  /** Stop recording and return the audio blob. */
  stop: () => Promise<Blob>;
  /** Cancel recording without returning data. */
  cancel: () => void;
  /** The raw MediaStream (for cleanup). */
  stream: MediaStream;
}

/**
 * Start recording audio from the user's microphone.
 * Returns a handle to stop/cancel the recording.
 * Automatically stops after MAX_DURATION_MS (2 minutes).
 */
export async function startRecording(
  onAutoStop?: () => void,
  signal?: AbortSignal,
): Promise<RecordingHandle> {
  if (signal?.aborted) {
    throw new DOMException('Recording cancelled', 'AbortError');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

  function stopStream() {
    for (const track of stream.getTracks()) track.stop();
  }

  // Permission may resolve after the caller cancelled/unmounted.
  if (signal?.aborted) {
    stopStream();
    throw new DOMException('Recording cancelled', 'AbortError');
  }

  // Pick a supported MIME type
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : '';

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch (err) {
    stopStream();
    throw err;
  }
  const chunks: Blob[] = [];

  let autoStopTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    autoStopTimer = null;
    if (recorder.state === 'recording') {
      recorder.stop();
      onAutoStop?.();
    }
  }, MAX_DURATION_MS);

  function cleanup() {
    if (autoStopTimer) {
      clearTimeout(autoStopTimer);
      autoStopTimer = null;
    }
    stopStream();
  }

  function makeBlob() {
    return new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
  }

  let stopPromise: Promise<Blob> | null = null;
  let stopResolve: ((blob: Blob) => void) | null = null;
  let stoppedBlob: Blob | null = null;

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    cleanup();
    const blob = makeBlob();
    stoppedBlob = blob;
    const resolve = stopResolve;
    stopResolve = null;
    resolve?.(blob);
  };

  try {
    recorder.start();
  } catch (err) {
    cleanup();
    throw err;
  }

  return {
    stop: () => {
      if (stopPromise) return stopPromise;
      stopPromise = new Promise<Blob>((resolve) => {
        if (stoppedBlob) {
          resolve(stoppedBlob);
          return;
        }
        stopResolve = resolve;
        if (recorder.state === 'recording') {
          recorder.stop();
        }
        // If auto-stop already called recorder.stop(), wait for its stop event
        // so the final dataavailable chunk is included.
      });
      return stopPromise;
    },
    cancel: () => {
      cleanup();
      if (recorder.state === 'recording') recorder.stop();
    },
    stream,
  };
}

/** Check if the browser supports audio recording. */
export function isRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined' &&
    window.isSecureContext
  );
}
