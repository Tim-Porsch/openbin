import { AlertCircle, Loader2, QrCode, X } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, apiFetch } from '@/lib/api';
import { compactQrPattern } from '@/lib/constants';
import { BIN_URL_REGEX } from '@/lib/qr';
import { cn, focusRing, haptic } from '@/lib/utils';
import { scanFrame } from './scanFrame';

// Keep passive scanning light: at most ~3 decoded frames per second.
const SCAN_INTERVAL_MS = 1000 / 3;
const HINT_DURATION_MS = 3000;

type QrTarget = { kind: 'bin'; binId: string } | { kind: 'token'; token: string };

export interface CaptureQrHintProps {
  videoRef: RefObject<HTMLVideoElement>;
  enabled: boolean;
}

/** Accept only known OpenBin QR payloads; every other URL/text is ignored. */
function parseOpenBinQr(text: string): QrTarget | null {
  const match = text.match(BIN_URL_REGEX);
  if (match?.[1]) return { kind: 'bin', binId: match[1] };
  const token = text.match(compactQrPattern)?.[1];
  if (token) return { kind: 'token', token };
  return null;
}

function qrTargetKey(target: QrTarget): string {
  return target.kind === 'bin' ? `bin:${target.binId}` : `token:${target.token.toUpperCase()}`;
}

function openErrorText(err: unknown): string {
  const status = err instanceof ApiError ? err.status : undefined;
  if (status === 410) return 'Diese Kiste wurde gelöscht';
  if (status === 403) return 'Kein Zugriff auf diese Kiste';
  if (status === 404) return 'Kiste nicht gefunden';
  return 'Etikett konnte nicht geöffnet werden';
}

/**
 * Passively watches the already-running capture camera for an OpenBin QR code.
 * It never navigates on its own; a detected label becomes a tappable hint that
 * expires so the camera can keep scanning for another label.
 */
export function CaptureQrHint({ videoRef, enabled }: CaptureQrHintProps) {
  const navigate = useNavigate();
  const [target, setTarget] = useState<QrTarget | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const requestRef = useRef(0);
  const openingRef = useRef(false);
  const targetRef = useRef<QrTarget | null>(null);
  const dismissedRef = useRef<string | null>(null);
  const targetKey = target ? qrTargetKey(target) : null;

  // Invalidate pending lookups when the component goes away.
  useEffect(() => {
    return () => {
      requestRef.current += 1;
    };
  }, []);

  // Reset any hint and abort a pending lookup when capture scanning turns off.
  useEffect(() => {
    if (enabled) return;
    requestRef.current += 1;
    openingRef.current = false;
    targetRef.current = null;
    dismissedRef.current = null;
    setTarget(null);
    setOpening(false);
    setError('');
  }, [enabled]);

  // Hide a detected label automatically so stale hints never linger.
  useEffect(() => {
    if (!targetKey) return;
    const timeout = window.setTimeout(() => {
      if (opening) return;
      dismissedRef.current = targetKey;
      targetRef.current = null;
      setTarget(null);
      setError('');
    }, HINT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [targetKey, opening]);

  useEffect(() => {
    if (!enabled) return;
    const video = videoRef.current;
    if (!video || typeof Worker === 'undefined') return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const context: CanvasRenderingContext2D = ctx;

    let stopped = false;
    let worker: Worker | undefined;
    let timer: number | undefined;
    let pass = 0;
    let started = 0;

    try {
      worker = new Worker(new URL('./qr.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return;
    }

    function stop() {
      stopped = true;
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      worker?.terminate();
      worker = undefined;
    }

    function schedule(delay: number) {
      if (stopped) return;
      timer = window.setTimeout(scan, delay);
    }

    function scan() {
      timer = undefined;
      if (stopped) return;
      const preview = videoRef.current;
      if (!preview || preview.readyState < 2 || !preview.videoWidth || !preview.videoHeight) {
        schedule(SCAN_INTERVAL_MS);
        return;
      }
      try {
        started = performance.now();
        const frame = scanFrame(preview.videoWidth, preview.videoHeight, pass === 1);
        pass = (pass + 1) % 2;
        if (canvas.width !== frame.outputWidth) canvas.width = frame.outputWidth;
        if (canvas.height !== frame.outputHeight) canvas.height = frame.outputHeight;
        context.drawImage(preview, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        worker?.postMessage(pixels, [pixels.data.buffer]);
      } catch {
        stop();
      }
    }

    worker.onmessage = ({ data }: MessageEvent<string | null>) => {
      if (stopped) return;
      if (typeof data === 'string') {
        const parsed = parseOpenBinQr(data);
        if (parsed) {
          const key = qrTargetKey(parsed);
          if (!openingRef.current && dismissedRef.current !== key) {
            dismissedRef.current = null;
            if (!targetRef.current || qrTargetKey(targetRef.current) !== key) {
              targetRef.current = parsed;
              setTarget(parsed);
              setError('');
            }
          }
        } else {
          dismissedRef.current = null;
        }
      } else {
        dismissedRef.current = null;
      }
      schedule(Math.max(0, SCAN_INTERVAL_MS - (performance.now() - started)));
    };
    worker.onerror = () => stop();

    scan();
    return stop;
  }, [enabled, videoRef]);

  async function openTarget() {
    if (!target || openingRef.current) return;

    if (target.kind === 'bin') {
      haptic();
      navigate(`/bin/${encodeURIComponent(target.binId)}`, { replace: true });
      return;
    }

    const request = ++requestRef.current;
    openingRef.current = true;
    setOpening(true);
    setError('');
    try {
      const resolved = await apiFetch<{ id: string }>(
        `/api/bins/qr/${encodeURIComponent(target.token)}`,
      );
      if (request !== requestRef.current) return;
      const binId = resolved?.id;
      if (typeof binId !== 'string' || !/^[\w-]{4,36}$/.test(binId)) {
        throw new Error('Ungültiger QR-Link');
      }
      haptic();
      navigate(`/bin/${encodeURIComponent(binId)}`, { replace: true });
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(openErrorText(err));
    } finally {
      if (request === requestRef.current) {
        openingRef.current = false;
        setOpening(false);
      }
    }
  }

  function dismissHint() {
    if (target) dismissedRef.current = qrTargetKey(target);
    requestRef.current += 1;
    openingRef.current = false;
    targetRef.current = null;
    setTarget(null);
    setOpening(false);
    setError('');
  }

  if (!enabled || !target) return null;

  const Icon = error ? AlertCircle : opening ? Loader2 : QrCode;
  const label = error
    ? `${error} – erneut tippen`
    : opening
      ? 'Kiste wird geöffnet…'
      : 'QR-Code erkannt – tippen zum Öffnen';

  return (
    <div className="absolute left-1/2 top-[100px] z-20 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-start gap-1.5">
      <button
        type="button"
        onClick={openTarget}
        disabled={opening}
        aria-busy={opening}
        className={cn(
          focusRing,
          'flex min-w-0 flex-1 items-start gap-2 rounded-2xl bg-black/75 px-3.5 py-2 text-left text-[13px]',
          'font-medium leading-snug text-white shadow-lg backdrop-blur whitespace-normal break-words',
          'focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.98] disabled:opacity-80',
        )}
      >
        <Icon
          className={cn('mt-0.5 h-4 w-4 shrink-0', opening && !error && 'animate-spin')}
          aria-hidden="true"
        />
        <span className="min-w-0 break-words">{label}</span>
      </button>
      <button
        type="button"
        onClick={dismissHint}
        aria-label="Hinweis schließen"
        className={cn(
          focusRing,
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/75 text-white shadow-lg backdrop-blur',
          'focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.95]',
        )}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
