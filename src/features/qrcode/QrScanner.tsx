import { Flashlight, FlashlightOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/utils';
import { scanFrame } from './scanFrame';

interface ScannerProps {
  paused?: boolean;
  onScanSuccess: (decodedText: string) => void;
}

type CameraOptions = MediaTrackConstraintSet & { focusMode?: string; torch?: boolean };

export function QrScanner({ paused, onScanSuccess }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [light, setLight] = useState<MediaStreamTrack | null>(null);
  const [lightHint, setLightHint] = useState('');
  const [switching, setSwitching] = useState(false);
  const [lit, setLit] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry explicitly restarts the camera after an error.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || paused) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let worker: Worker | undefined;
    let timer: number | undefined;

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      worker?.terminate();
      for (const track of stream?.getTracks() ?? []) track.stop();
      if (video && video.srcObject === stream) video.srcObject = null;
    }

    function fail(reason: unknown) {
      if (stopped) return;
      stop();
      setLight(null);
      setLoading(false);
      setError(getErrorMessage(reason, 'Scanner konnte nicht gestartet werden'));
    }

    async function start(preview: HTMLVideoElement) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera nicht verfügbar. Bitte verwende HTTPS.');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (stopped) return stop();
      preview.srcObject = stream;
      await preview.play();
      if (stopped) return;
      const [track] = stream.getVideoTracks();
      const caps = track.getCapabilities?.() as
        | (MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean })
        | undefined;
      if (caps?.focusMode?.includes('continuous')) {
        const focus: CameraOptions = { focusMode: 'continuous' };
        void track.applyConstraints({ advanced: [focus] }).catch(() => {});
      }
      const supported = navigator.mediaDevices.getSupportedConstraints?.() as { torch?: boolean } | undefined;
      if (caps?.torch ?? supported?.torch) setLight(track);
      setLoading(false);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Kamerabilder nicht verfügbar');
      const decoder = new Worker(new URL('./qr.worker.ts', import.meta.url), { type: 'module' });
      worker = decoder;
      let pass = 0;
      let started = 0;
      function scan() {
        if (stopped || !ctx) return;
        if (preview.readyState < 2 || !preview.videoWidth || !preview.videoHeight) {
          timer = window.setTimeout(scan, 100);
          return;
        }
        try {
          started = performance.now();
          const frame = scanFrame(preview.videoWidth, preview.videoHeight, pass === 1);
          // A second pixel scale helps when a thin finder ring falls between pixels.
          if (pass === 2) {
            const scale = frame.outputWidth < 500 ? 1.4 : 0.8;
            frame.outputWidth = Math.round(frame.outputWidth * scale);
            frame.outputHeight = Math.round(frame.outputHeight * scale);
          }
          pass = (pass + 1) % 3;
          if (canvas.width !== frame.outputWidth) canvas.width = frame.outputWidth;
          if (canvas.height !== frame.outputHeight) canvas.height = frame.outputHeight;
          ctx.drawImage(preview, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          decoder.postMessage(pixels, [pixels.data.buffer]);
        } catch (err) {
          fail(err);
        }
      }
      decoder.onerror = () => fail(new Error('QR-Decoder nicht verfügbar. Versuche es erneut oder gib den Code unten ein.'));
      // Keep at most one frame in flight, even on slower phones.
      decoder.onmessage = ({ data }: MessageEvent<string | null>) => {
        if (stopped) return;
        if (data) {
          stop();
          setLight(null);
          onScanSuccess(data);
        } else {
          timer = window.setTimeout(scan, Math.max(0, 100 - (performance.now() - started)));
        }
      };
      scan();
    }

    setLoading(true);
    setError('');
    setLight(null);
    setLit(false);
    setLightHint('');
    void start(video).catch(fail);
    return stop;
  }, [paused, onScanSuccess, attempt]);

  useEffect(() => {
    if (!lightHint) return;
    const timeout = window.setTimeout(() => setLightHint(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [lightHint]);

  async function toggleLight() {
    if (!light) {
      setLightHint('Dieser Browser oder diese Kamera bietet keine Taschenlampensteuerung. Versuche es mit mehr Licht.');
      return;
    }
    const options: CameraOptions = { torch: !lit };
    setSwitching(true);
    try {
      await light.applyConstraints({ advanced: [options] });
      const settings = light.getSettings() as MediaTrackSettings & { torch?: boolean };
      if (settings.torch === undefined) {
        setLit(!lit);
        setLightHint('Die Kamera kann den Status der Taschenlampe nicht melden.');
      } else if (settings.torch !== !lit) {
        setLightHint('Die Kamera hat die Änderung der Taschenlampe nicht bestätigt.');
      } else {
        setLit(settings.torch);
        setLightHint('');
      }
    } catch {
      setLightHint('Taschenlampe konnte nicht umgeschaltet werden. Versuche es mit mehr Licht.');
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="relative">
      <video
        ref={videoRef}
        muted
        playsInline
        className="w-full max-h-[48dvh] object-contain rounded-[var(--radius-lg)] bg-black"
        hidden={!!error || paused}
      />
      {loading && !paused && (
        <p className="absolute inset-0 grid place-items-center text-white">Kamera wird gestartet…</p>
      )}
      {!paused && !error && (
        <Button
          type="button"
          className="absolute right-2 bottom-2"
          size="icon"
          disabled={loading || switching}
          aria-label="Taschenlampe"
          aria-pressed={lit}
          onClick={toggleLight}
        >
          {lit ? <FlashlightOff /> : <Flashlight />}
        </Button>
      )}
      {lightHint && !paused && !error && (
        <output className="absolute left-2 right-2 bottom-16 rounded-lg bg-black/85 p-2 text-sm text-white">
          {lightHint}
        </output>
      )}
      {error && (
        <div className="flex flex-col items-center gap-3 text-center">
          <p role="alert">{error}</p>
          <Button type="button" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Erneut versuchen
          </Button>
        </div>
      )}
    </div>
  );
}
