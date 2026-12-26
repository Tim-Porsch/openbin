import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { mapAiError } from '@/features/ai/aiErrors';
import { apiFetch } from '@/lib/api';
import type { RecordingHandle } from '@/lib/audioRecorder';
import { startRecording } from '@/lib/audioRecorder';
import { Events, notify } from '@/lib/eventBus';

export type TranscriptionState = 'idle' | 'recording' | 'transcribing';

interface TranscribeResponse {
  text: string;
}

interface UseTranscriptionOptions {
  onTranscribed: (text: string) => void;
}

export function useTranscription({ onTranscribed }: UseTranscriptionOptions) {
  const { showToast } = useToast();

  const [state, setState] = useState<TranscriptionState>('idle');
  const [isRequesting, setIsRequesting] = useState(false);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recordingRef = useRef<RecordingHandle | null>(null);
  const stoppingRef = useRef<RecordingHandle | null>(null);
  const sessionRef = useRef(0);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const startAbortRef = useRef<AbortController | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const startRef = useRef<() => void>(() => {});
  const onTranscribedRef = useRef(onTranscribed);
  onTranscribedRef.current = onTranscribed;

  const isRecording = state === 'recording';
  const isBusy = state !== 'idle' || isRequesting;

  // Tick elapsed time during recording
  useEffect(() => {
    if (!isRecording) return;
    setDuration(0);
    const id = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current += 1;
      busyRef.current = false;
      startAbortRef.current?.abort();
      startAbortRef.current = null;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      const handle = recordingRef.current;
      recordingRef.current = null;
      stoppingRef.current = null;
      handle?.cancel();
    };
  }, []);

  const cancel = useCallback(() => {
    sessionRef.current += 1;
    busyRef.current = false;
    startAbortRef.current?.abort();
    startAbortRef.current = null;
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    const handle = recordingRef.current;
    recordingRef.current = null;
    stoppingRef.current = null;
    handle?.cancel();
    setIsRequesting(false);
    setState('idle');
    setDuration(0);
    setError(null);
  }, []);

  const transcribeHandle = useCallback(async (handle: RecordingHandle, session: number) => {
    if (sessionRef.current !== session) return;
    if (stoppingRef.current === handle) return;
    stoppingRef.current = handle;

    setIsRequesting(false);
    setState('transcribing');

    let fetchController: AbortController | null = null;
    try {
      const blob = await handle.stop();
      if (stoppingRef.current === handle) stoppingRef.current = null;
      if (recordingRef.current === handle) recordingRef.current = null;
      if (sessionRef.current !== session || !mountedRef.current) return;

      if (blob.size < 1000) {
        showToast({ message: 'Keine Audioaufnahme vorhanden', variant: 'warning' });
        setState('idle');
        setDuration(0);
        busyRef.current = false;
        return;
      }

      const formData = new FormData();
      let ext = 'webm';
      if (blob.type.includes('mp4')) ext = 'mp4';
      else if (blob.type.includes('ogg')) ext = 'ogg';
      formData.append('audio', blob, `recording.${ext}`);

      fetchController = new AbortController();
      fetchAbortRef.current = fetchController;
      const result = await apiFetch<TranscribeResponse>('/api/ai/transcribe', {
        method: 'POST',
        body: formData,
        signal: fetchController.signal,
      });
      if (fetchAbortRef.current === fetchController) fetchAbortRef.current = null;
      if (sessionRef.current !== session || !mountedRef.current) return;

      notify(Events.PLAN); // AI credit used

      const text = result.text.trim();
      if (!text) {
        showToast({ message: 'Keine Sprache erkannt. Versuch es noch einmal.', variant: 'warning' });
        setState('idle');
        setDuration(0);
        busyRef.current = false;
        return;
      }

      setState('idle');
      setDuration(0);
      busyRef.current = false;
      onTranscribedRef.current(text);
    } catch (err) {
      if (fetchAbortRef.current === fetchController) fetchAbortRef.current = null;
      if (stoppingRef.current === handle) stoppingRef.current = null;
      if (recordingRef.current === handle) recordingRef.current = null;
      if (sessionRef.current !== session || !mountedRef.current) return;

      const message = mapAiError(err, 'Transkription fehlgeschlagen. Versuch es noch einmal.');
      setError(message);
      showToast({
        message,
        variant: 'error',
        action: { label: 'Erneut versuchen', onClick: () => startRef.current() },
      });
      setState('idle');
      setDuration(0);
      busyRef.current = false;
    }
  }, [showToast]);

  const start = useCallback(async () => {
    if (!mountedRef.current || busyRef.current) return;
    busyRef.current = true;

    const session = ++sessionRef.current;
    const controller = new AbortController();
    startAbortRef.current = controller;
    setError(null);
    setIsRequesting(true);
    setDuration(0);

    try {
      let handle: RecordingHandle | null = null;
      handle = await startRecording(() => {
        if (sessionRef.current === session && handle) {
          void transcribeHandle(handle, session);
        }
      }, controller.signal);
      if (startAbortRef.current === controller) startAbortRef.current = null;

      // Cancelled or unmounted while waiting for microphone permission.
      if (sessionRef.current !== session || !mountedRef.current) {
        handle.cancel();
        return;
      }

      recordingRef.current = handle;
      setIsRequesting(false);
      setState('recording');
    } catch (err) {
      if (startAbortRef.current === controller) startAbortRef.current = null;
      if (sessionRef.current !== session || !mountedRef.current) return;

      setIsRequesting(false);
      setState('idle');
      busyRef.current = false;

      if (err instanceof DOMException && err.name === 'AbortError') return;

      let message = 'Aufnahme konnte nicht gestartet werden';
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') message = 'Der Zugriff auf das Mikrofon wurde vom Browser verweigert';
        else if (err.name === 'NotFoundError') message = 'Kein Mikrofon auf diesem Gerät gefunden';
        else if (err.name === 'NotReadableError') message = 'Das Mikrofon wird von einer anderen App verwendet';
        else message = `Aufnahmefehler: ${err.name}`;
      }
      setError(message);
      showToast({ message, variant: 'error' });
    }
  }, [showToast, transcribeHandle]);
  startRef.current = start;

  const stop = useCallback(() => {
    const handle = recordingRef.current;
    if (!handle) return;
    void transcribeHandle(handle, sessionRef.current);
  }, [transcribeHandle]);

  return { state, duration, error, isRequesting, isBusy, start, stop, cancel };
}
