import { AlertCircle, Loader2, QrCode } from 'lucide-react';
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, apiFetch } from '@/lib/api';
import { compactQrPattern } from '@/lib/constants';
import { BIN_URL_REGEX } from '@/lib/qr';
import { cn, haptic } from '@/lib/utils';
import { projectQrCorners, type QrPoint, qrCornerPath } from './captureQrGeometry';
import { scanFrame } from './scanFrame';
import './captureQrHint.css';

// Keep passive scanning light: at most ~3 decoded frames per second.
const SCAN_INTERVAL_MS = 1000 / 3;
// Full-frame and center passes can detect different codes. Allow one missed pass.
// Keep a detection through all three scales plus worker latency.
const LOST_AFTER_MS = 1350;
const FADE_MS = 160;
const ERROR_DURATION_MS = 3000;
const CORNER_NAMES = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

type QrTarget = { kind: 'bin'; binId: string } | { kind: 'token'; token: string };
type QrGeometry = NonNullable<ReturnType<typeof projectQrCorners>>;
type LocatedQr = { text: string; corners?: QrPoint[]; approximate?: true };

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

function labelPosition({ labelX, labelY }: QrGeometry): CSSProperties {
  return { '--qr-label-x': `${labelX}px`, '--qr-label-y': `${labelY}px` } as CSSProperties;
}

/**
 * Passively watches the already-running capture camera for an OpenBin QR code.
 * The marker follows a visible code; opening its bin always requires a tap.
 */
export function CaptureQrHint({ videoRef, enabled }: CaptureQrHintProps) {
  const navigate = useNavigate();
  const [hint, setHint] = useState<{ target: QrTarget; geometry: QrGeometry | null; fading: boolean } | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<{ message: string; geometry: QrGeometry | null } | null>(null);
  const requestRef = useRef(0);
  const openingRef = useRef<string | null>(null);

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
    openingRef.current = null;
    setHint(null);
    setOpening(false);
    setError(null);
  }, [enabled]);

  useEffect(() => {
    if (!error) return;
    const timeout = window.setTimeout(() => setError(null), ERROR_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [error]);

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
    let lossTimer: number | undefined;
    let pass = 0;
    let started = 0;
    let lastTarget: string | null = null;
    let pending:
      | { frame: ReturnType<typeof scanFrame>; width: number; height: number }
      | undefined;

    try {
      worker = new Worker(new URL('./qr.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return;
    }

    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(lossTimer);
      observer?.disconnect();
      video?.removeEventListener('resize', clearHint);
      worker?.terminate();
      worker = undefined;
    }

    function clearHint() {
      window.clearTimeout(lossTimer);
      setHint(null);
    }

    let previewRect = video.getBoundingClientRect();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      if (stopped) return;
      const rect = video.getBoundingClientRect();
      if (rect.width !== previewRect.width || rect.height !== previewRect.height) clearHint();
      previewRect = rect;
    });
    observer?.observe(video);
    video.addEventListener('resize', clearHint);

    function schedule(delay: number) {
      if (stopped) return;
      timer = window.setTimeout(scan, delay);
    }

    function scan() {
      timer = undefined;
      if (stopped) return;
      const preview = videoRef.current;
      const width = preview?.videoWidth ?? 0;
      const height = preview?.videoHeight ?? 0;
      if (!preview || preview.readyState < 2 || !width || !height) {
        schedule(SCAN_INTERVAL_MS);
        return;
      }
      try {
        started = performance.now();
        const frame = scanFrame(width, height, pass === 1);
        // Match the dedicated scanner's extra pixel scale: a thin finder ring
        // can otherwise fall between pixels on high- or low-resolution feeds.
        if (pass === 2) {
          const scale = frame.outputWidth < 500 ? 1.4 : 0.8;
          frame.outputWidth = Math.round(frame.outputWidth * scale);
          frame.outputHeight = Math.round(frame.outputHeight * scale);
        }
        pass = (pass + 1) % 3;
        if (canvas.width !== frame.outputWidth) canvas.width = frame.outputWidth;
        if (canvas.height !== frame.outputHeight) canvas.height = frame.outputHeight;
        context.drawImage(preview, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        pending = { frame, width, height };
        worker?.postMessage({ frame: pixels, locate: true }, [pixels.data.buffer]);
      } catch {
        fail();
      }
    }

    function fail() {
      clearHint();
      stop();
    }

    worker.onmessage = ({ data }: MessageEvent<LocatedQr | null>) => {
      if (stopped || !pending) return;
      const { frame, width, height } = pending;
      pending = undefined;
      schedule(Math.max(0, SCAN_INTERVAL_MS - (performance.now() - started)));
      const target = typeof data?.text === 'string' ? parseOpenBinQr(data.text) : null;
      if (!target || !data) return;
      const key = qrTargetKey(target);
      if (openingRef.current && openingRef.current !== key) return;

      const preview = videoRef.current;
      if (!preview || preview.videoWidth !== width || preview.videoHeight !== height) return;
      let geometry: QrGeometry | null = null;
      const rect = preview.getBoundingClientRect();
      if (Array.isArray(data.corners)) {
        geometry = projectQrCorners(data.corners, frame, width, height, rect.width, rect.height);
        // Never relocate a hidden label into the visible preview.
        if (!geometry) {
          clearHint();
          return;
        }
      } else {
        // Without coordinates the fallback is safe only when the entire
        // sampled rectangle was visible through the object-cover crop.
        const scale = Math.max(rect.width / width, rect.height / height);
        if (!scale || frame.w * scale > rect.width + 1 || frame.h * scale > rect.height + 1) return;
      }
      // Curved recovery can verify the code without exact corners. Keep the
      // tap available via a safe fallback instead of discarding the match.

      if (key !== lastTarget) {
        lastTarget = key;
        setError(null);
        haptic(8);
      }
      setHint({ target, geometry, fading: false });
      window.clearTimeout(lossTimer);
      lossTimer = window.setTimeout(() => {
        setHint((current) => current && { ...current, fading: true });
        lossTimer = window.setTimeout(() => setHint(null), FADE_MS);
      }, LOST_AFTER_MS);
    };
    worker.onerror = fail;

    scan();
    return stop;
  }, [enabled, videoRef]);

  async function openTarget() {
    if (!hint || hint.fading || openingRef.current) return;
    const { target } = hint;

    if (target.kind === 'bin') {
      navigate(`/bin/${encodeURIComponent(target.binId)}`, { replace: true });
      return;
    }

    const request = ++requestRef.current;
    openingRef.current = qrTargetKey(target);
    setOpening(true);
    setError(null);
    try {
      const resolved = await apiFetch<{ id: string }>(
        `/api/bins/qr/${encodeURIComponent(target.token)}`,
      );
      if (request !== requestRef.current) return;
      const binId = resolved?.id;
      if (typeof binId !== 'string' || !/^[\w-]{4,36}$/.test(binId)) {
        throw new Error('Ungültiger QR-Link');
      }
      navigate(`/bin/${encodeURIComponent(binId)}`, { replace: true });
    } catch (err) {
      if (request !== requestRef.current) return;
      setError({ message: openErrorText(err), geometry: hint.geometry });
    } finally {
      if (request === requestRef.current) {
        openingRef.current = null;
        setOpening(false);
      }
    }
  }

  if (!enabled || (!hint && !error)) return null;

  const Icon = error ? AlertCircle : opening ? Loader2 : QrCode;
  const label = opening ? 'Kiste wird geöffnet…' : 'Kiste öffnen';

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {hint && (
        <button
          type="button"
          onClick={openTarget}
          disabled={opening || hint.fading}
          aria-busy={opening}
          aria-hidden={hint.fading || undefined}
          className={cn('capture-qr-hint group pointer-events-none absolute inset-0 outline-none', hint.fading && 'opacity-0')}
        >
          {hint.geometry && (() => {
            const { points } = hint.geometry;
            return (
            <svg aria-hidden="true" className="absolute inset-0 h-full w-full">
              <polygon
                points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
                fill="transparent"
                className={!hint.fading && !opening ? 'pointer-events-auto' : undefined}
              />
              <g key={qrTargetKey(hint.target)} className="capture-qr-hint__corners">
                {CORNER_NAMES.map((name, index) => {
                  const point = points[index];
                  return (
                    <path
                      key={name}
                      className="capture-qr-hint__corner"
                      style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
                      d={qrCornerPath(point, points[(index + 3) % 4], points[(index + 1) % 4])}
                    />
                  );
                })}
              </g>
            </svg>
            );
          })()}
          <span
            data-above={hint.geometry?.labelAbove}
            data-fallback={!hint.geometry || undefined}
            style={hint.geometry ? labelPosition(hint.geometry) : undefined}
            className={cn(
              'capture-qr-hint__label-position absolute flex min-h-8 w-max max-w-40 flex-col items-center justify-center rounded-2xl bg-black/80 px-3 py-1.5 text-center text-xs font-medium text-white shadow-lg',
              'group-focus-visible:ring-2 group-focus-visible:ring-white',
              !hint.fading && !opening && 'pointer-events-auto',
            )}
          >
            <span className="flex items-center gap-1.5">
              <Icon className={cn('size-3.5 shrink-0', opening && 'motion-safe:animate-spin')} aria-hidden="true" />
              {label}
            </span>
            {!hint.fading && error && <output>{error.message} – erneut tippen</output>}
          </span>
        </button>
      )}
      {(!hint || hint.fading) && error && (
        <output
          data-above={error.geometry?.labelAbove}
          data-fallback={!error.geometry || undefined}
          style={error.geometry ? labelPosition(error.geometry) : undefined}
          className="capture-qr-hint__label-position absolute w-max max-w-40 rounded-2xl bg-black/80 px-3 py-1.5 text-center text-xs font-medium text-white shadow-lg"
        >
          {error.message}
        </output>
      )}
    </div>
  );
}
