import { Camera, Images, Layers, Sparkles, SquarePen, SwitchCamera, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MAX_AI_PHOTOS, settingsSupportsTranscription } from '@/features/ai/aiConstants';
import { useAiSettings } from '@/features/ai/useAiSettings';
import { useCreateBin } from '@/features/bins/useCreateBin';
import { useActiveLocation } from '@/features/locations/useLocations';
import { PhotoDescription } from '@/features/photos/PhotoDescription';
import { useAiEnabled } from '@/lib/aiToggle';
import { isRecordingSupported } from '@/lib/audioRecorder';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { cn, focusRing, haptic, pluralize } from '@/lib/utils';
import { CaptureQrHint } from '../qrcode/CaptureQrHint';
import { CameraStartScreen } from './CameraStartScreen';
import { setCapturedPhotos, setCapturedReturnTarget } from './capturedPhotos';
import { buildQuickCaptureFormData, toCaptureFiles } from './quickCapture';
import { ShutterButton } from './ShutterButton';
import { useCaptureGrouping } from './useCaptureGrouping';

type QuickCaptureView = 'camera' | 'review';

export function QuickCapture() {
  const navigate = useNavigate();
  const t = useTerminology();
  const activeLocation = useActiveLocation();
  const { demoMode } = useAuth();
  const { settings: aiSettings, isLoading: settingsLoading } = useAiSettings();
  const { aiEnabled, isLoading: preferencesLoading } = useAiEnabled();

  const {
    videoRef,
    pendingCaptures,
    isStreaming,
    error,
    photos,
    startCamera,
    stopCamera,
    flipCamera,
    capture,
    removePhoto,
    importFiles,
    cleanup,
  } = useCaptureGrouping();

  const [startedAt] = useState(() => new Date());
  const [description, setDescription] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [view, setView] = useState<QuickCaptureView>(() => (photos.length > 0 ? 'review' : 'camera'));
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(
    () => photos[photos.length - 1]?.id ?? null,
  );
  const photoCountRef = useRef(photos.length);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { submit, loading, recovery } = useCreateBin(activeLocation?.id ?? null, ({ id }) => {
    navigate(`/bin/${id}`, { replace: true });
  });

  const hasCamera = !!navigator.mediaDevices?.getUserMedia;
  const aiConfigured = aiEnabled && !!aiSettings && !demoMode;
  const canTranscribe =
    aiConfigured && settingsSupportsTranscription(aiSettings) && isRecordingSupported();

  useWarnOnUnload(photos.length > 0 || !!description.trim());
  useEffect(() => cleanup, [cleanup]);
  // Release the lens while reviewing or recording audio. Flip starts its own stream.
  // biome-ignore lint/correctness/useExhaustiveDependencies: changing facing mode must not restart a second time
  useEffect(() => {
    if (view === 'review') stopCamera();
    else if (hasCamera) void startCamera();
  }, [hasCamera, view, stopCamera]);

  // Enter the large-photo review after a capture/gallery import and fall back
  // to the live camera when the last photo is deleted.
  useEffect(() => {
    const previousCount = photoCountRef.current;
    photoCountRef.current = photos.length;

    if (photos.length === 0) {
      setSelectedPhotoId(null);
      setView('camera');
      return;
    }
    if (photos.length > previousCount) {
      setSelectedPhotoId(photos[photos.length - 1].id);
      setView('review');
      return;
    }
    if (!selectedPhotoId || !photos.some((photo) => photo.id === selectedPhotoId)) {
      setSelectedPhotoId(photos[photos.length - 1].id);
    }
  }, [photos, selectedPhotoId]);

  const selectedPhoto =
    photos.find((photo) => photo.id === selectedPhotoId) ?? photos[photos.length - 1] ?? null;
  const showReview = view === 'review' && selectedPhoto !== null;
  const remaining = Math.max(0, MAX_AI_PHOTOS - photos.length - pendingCaptures);
  const busy = loading || voiceBusy;
  const canSave = photos.length > 0 && pendingCaptures === 0 && !busy && !settingsLoading && !preferencesLoading && !!activeLocation?.id;

  const confirmDiscard = useCallback(() => {
    if (photos.length > 0) {
      return window.confirm(`${pluralize(photos.length, 'Foto', 'Fotos')} verwerfen?`);
    }
    if (description.trim()) {
      return window.confirm('Beschreibung verwerfen?');
    }
    return true;
  }, [description, photos.length]);

  const handleClose = useCallback(() => {
    if (loading) return;
    if (!confirmDiscard()) return;
    navigate(-1);
  }, [confirmDiscard, loading, navigate]);

  const handleManualCreate = useCallback(() => {
    if (loading) return;
    if (!confirmDiscard()) return;
    navigate('/new-bin', { replace: true });
  }, [confirmDiscard, loading, navigate]);

  const handleBatch = useCallback(() => {
    if (photos.length > 0 || loading || !confirmDiscard()) return;
    navigate('/capture?batch=1', { replace: true });
  }, [loading, navigate, photos.length, confirmDiscard]);

  const handleGallery = useCallback(() => {
    if (remaining <= 0 || loading) return;
    fileInputRef.current?.click();
  }, [loading, remaining]);

  const handleFileInput = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files || files.length === 0) return;
      if (files.length > remaining) {
        window.alert(`Wähle bis zu ${remaining} weitere Fotos für diese ${t.bin} aus.`);
      } else {
        importFiles(Array.from(files));
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [importFiles, remaining, t.bin],
  );

  const handleAddAnother = useCallback(() => {
    if (busy) return;
    if (!hasCamera) return handleGallery();
    setView('camera');
  }, [busy, hasCamera, handleGallery]);

  const handleDelete = useCallback(() => {
    if (!selectedPhoto || busy) return;
    removePhoto(selectedPhoto.id);
  }, [busy, removePhoto, selectedPhoto]);

  const handleMoreOptions = useCallback(() => {
    if (busy || photos.length === 0) return;
    setCapturedPhotos(toCaptureFiles(photos));
    setCapturedReturnTarget('bin-create');
    navigate('/new-bin', { replace: true, state: { captureDescription: description } });
  }, [busy, description, navigate, photos]);

  const handleSave = useCallback(() => {
    if (!canSave) return;
    void submit(
      buildQuickCaptureFormData({
        photos,
        description,
        binLabel: t.Bin,
        startedAt,
        aiConfigured,
      }),
    );
  }, [aiConfigured, canSave, description, photos, startedAt, submit, t.Bin]);

  const iconButtonClass = cn(
    focusRing,
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/60 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
  );

  return (
    <div className="dark fixed inset-0 z-50 flex flex-col overflow-hidden bg-black text-[var(--text-primary)] [&:has(.capture-qr-hint)_.camera-instruction]:opacity-0">
      {/* Always rendered so videoRef is available when startCamera fires. */}
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-cover"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileInput}
      />

      {recovery ? (
        <div className="animate-fade-in relative z-40 flex flex-1 items-center justify-center overflow-y-auto p-5">
          <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5">
            {recovery}
          </div>
        </div>
      ) : (
        <>
          <header
            className="pointer-events-none relative z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-3 py-2 [&_button]:pointer-events-auto"
            style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0.5rem))' }}
          >
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              aria-label="Schließen"
              className={iconButtonClass}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              aria-live="polite"
              className="min-w-0 flex-1 truncate text-center text-[12px] font-medium tracking-wide text-white/90"
            >
              {showReview ? pluralize(photos.length, 'Foto', 'Fotos') : activeLocation?.name}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleGallery}
                disabled={remaining <= 0 || busy}
                aria-label="Fotogalerie öffnen"
                className={iconButtonClass}
              >
                <Images className="h-5 w-5" aria-hidden="true" />
              </button>
              {showReview ? (
                <button type="button" onClick={handleDelete} disabled={busy} aria-label="Foto löschen" className={iconButtonClass}>
                  <Trash2 className="size-5" aria-hidden="true" />
                </button>
              ) : <button
                type="button"
                onClick={handleManualCreate}
                disabled={loading}
                aria-label="Manuell erstellen"
                className={iconButtonClass}
              >
                <SquarePen className="h-5 w-5" aria-hidden="true" />
              </button>}
            </div>
          </header>

          <CaptureQrHint
            videoRef={videoRef}
            enabled={isStreaming && photos.length === 0 && !description.trim() && !pendingCaptures}
          />

          {showReview ? (
            <div className="animate-fade-in relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black px-2 py-2">
                <img
                  key={selectedPhoto.id}
                  src={selectedPhoto.thumbnailUrl}
                  alt="Aufgenommenes Foto"
                  className="animate-fade-in max-h-full max-w-full rounded-[var(--radius-md)] object-contain"
                />
              </div>

              {photos.length > 1 && (
                <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto bg-black/70 px-3 py-2">
                  {photos.map((photo, index) => {
                    const active = photo.id === selectedPhoto.id;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setSelectedPhotoId(photo.id)}
                        disabled={loading}
                        aria-label={`Foto ${index + 1} anzeigen`}
                        aria-pressed={active}
                        className={cn(
                          focusRing,
                          'h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border-2 transition-[border-color,opacity]',
                          active ? 'border-[var(--accent)]' : 'border-transparent opacity-70',
                        )}
                      >
                        <img
                          src={photo.thumbnailUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                className="camera-review max-h-[60dvh] shrink-0 overflow-y-auto border-t border-[var(--border-subtle)] bg-[#0e0e11] px-3 pt-2 sm:px-4"
                style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
              >
                <div className="mx-auto w-full max-w-xl space-y-2">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || remaining <= 0}
                      onClick={handleAddAnother}
                      className="min-h-11 flex-1 gap-2 text-[13px]"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Weiteres Foto
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={handleMoreOptions}
                      className="min-h-11 gap-2 text-[13px]"
                    >
                      Weitere Optionen
                    </Button>
                  </div>

                  <PhotoDescription
                    compact
                    id="quick-capture-description"
                    value={description}
                    onChange={setDescription}
                    onBusyChange={setVoiceBusy}
                    canRecord={canTranscribe}
                    disabled={loading}
                    placeholder="Was soll ich mir merken?"
                    maxLength={5000}
                  />

                  {aiConfigured ? (
                    <p className="flex items-start gap-2 text-[12px] leading-snug text-[var(--text-tertiary)]">
                      <Sparkles
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ai-accent)]"
                        aria-hidden="true"
                      />
                      <span>
                        Beim Speichern werden Fotos und Text an die KI gesendet. Sie ergänzt Name und Inhalt im Hintergrund.
                      </span>
                    </p>
                  ) : (
                    <p className="text-[12px] leading-snug text-[var(--text-tertiary)]">
                      Dein Text wird als Notiz gespeichert. Es wird keine KI verwendet.
                    </p>
                  )}

                  <div className="flex">
                    <Button
                      type="button"
                      disabled={!canSave}
                      onClick={handleSave}
                      className="min-h-12 w-full text-[15px]"
                    >
                      {loading ? 'Wird gespeichert…' : 'Speichern'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {!isStreaming && (
                <CameraStartScreen
                  hasCamera={hasCamera}
                  starting={hasCamera && !error}
                  error={error}
                  onStart={() => void startCamera()}
                  onCancel={photos.length ? () => setView('review') : handleClose}
                />
              )}

              {isStreaming && (
                <div
                  className="animate-fade-in pointer-events-none relative z-20 mt-auto bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-10 [&_button]:pointer-events-auto"
                  style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
                >
                  {pendingCaptures > 0 && (
                    <output className="mb-3 block text-center text-[12px] text-white/70">
                      Foto wird aufgenommen…
                    </output>
                  )}

                  {photos.length === 0 && (
                    <div className="mb-4 flex flex-col items-center gap-2">
                      {!description.trim() && <p className="camera-instruction rounded-full bg-black/55 px-3 py-1 text-xs text-white motion-safe:transition-opacity">Foto aufnehmen oder QR-Code antippen</p>}
                      <button
                        type="button"
                        onClick={handleBatch}
                        disabled={loading}
                        className={cn(
                          focusRing,
                          'flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-black/45 px-4 text-[13px] font-medium text-white/90 backdrop-blur-sm transition-colors hover:bg-black/60 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
                        )}
                      >
                        <Layers className="h-4 w-4" aria-hidden="true" />
                        Mehrere Kisten
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={flipCamera}
                      disabled={loading}
                      aria-label="Kamera wechseln"
                      className={cn(
                        focusRing,
                        'flex h-11 w-14 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
                      )}
                    >
                      <SwitchCamera className="h-6 w-6" aria-hidden="true" />
                    </button>

                    <ShutterButton
                      disabled={remaining <= 0 || pendingCaptures > 0 || loading}
                      onClick={() => { haptic(); capture(); }}
                      showAccentRing={photos.length === 0}
                    />

                    {photos.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const latest = photos[photos.length - 1];
                          setSelectedPhotoId(latest.id);
                          setView('review');
                        }}
                        disabled={loading}
                        aria-label={`${pluralize(photos.length, 'Foto', 'Fotos')} ansehen`}
                        className={cn(
                          focusRing,
                          'relative flex h-11 w-14 items-center justify-center focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                        )}
                      >
                        <span className="relative block h-10 w-10 overflow-hidden rounded-[var(--radius-sm)] border-2 border-white/70">
                          <img
                            src={photos[photos.length - 1].thumbnailUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </span>
                        <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-[var(--accent)] px-1 text-center text-[10px] font-semibold leading-5 text-white">
                          {photos.length}
                        </span>
                      </button>
                    ) : (
                      <span className="h-11 w-14" aria-hidden="true" />
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
