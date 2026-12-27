import { Check, Images, SquarePen, SwitchCamera, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MAX_AI_PHOTOS, settingsSupportsTranscription } from '@/features/ai/aiConstants';
import { useAiSettings } from '@/features/ai/useAiSettings';
import { useAreaList } from '@/features/areas/useAreas';
import { useCreateBin } from '@/features/bins/useCreateBin';
import { useActiveLocation } from '@/features/locations/useLocations';
import { useAiEnabled } from '@/lib/aiToggle';
import { isRecordingSupported } from '@/lib/audioRecorder';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { cn, focusRing, haptic, pluralize } from '@/lib/utils';
import { CaptureQrHint } from '../qrcode/CaptureQrHint';
import { CameraStartScreen } from './CameraStartScreen';
import { CapturedPhotoStrip } from './CapturedPhotoStrip';
import { CapturedPhotoViewer } from './CapturedPhotoViewer';
import { CaptureFinishView } from './CaptureFinishView';
import { setCapturedPhotos, setCapturedReturnTarget } from './capturedPhotos';
import { buildQuickCaptureFormData, toCaptureFiles } from './quickCapture';
import { ShutterButton } from './ShutterButton';
import { useCaptureGrouping } from './useCaptureGrouping';
import { useQuickCaptureArea } from './useQuickCaptureArea';
import { CaptureBackContext, useQuickCaptureBack } from './useQuickCaptureBack';

type QuickCaptureView = 'camera' | 'finish';

export function QuickCapture() {
  const navigate = useNavigate();
  const t = useTerminology();
  const activeLocation = useActiveLocation();
  const { demoMode, user } = useAuth();
  const { settings: aiSettings, isLoading: settingsLoading, loadFailed: aiFailed, retry: retryAi } = useAiSettings();
  const { aiEnabled, isLoading: preferencesLoading } = useAiEnabled();
  const areaList = useAreaList(activeLocation?.id);
  const areas = areaList.areas ?? [];
  const areasLoading = !!(areaList.isLoading || areaList.loadFailed);
  const loadError = areaList.loadFailed ? 'Bereiche' : aiEnabled && aiFailed ? 'KI-Einstellungen' : null;
  const { areaId, setAreaId, handleAreaCreated, commitArea } = useQuickCaptureArea({
    userId: user?.id,
    locationId: activeLocation?.id,
    areas,
    areasLoading,
  });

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
    clearPhotos,
    importFiles,
    cleanup,
  } = useCaptureGrouping();

  const [startedAt, setStartedAt] = useState(() => new Date());
  const [description, setDescription] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [view, setView] = useState<QuickCaptureView>('camera');
  const [viewingPhotoId, setViewingPhotoId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveNextRef = useRef(false);
  const savedAreaRef = useRef<string | null>(null);

  const confirmDiscard = useCallback(() => {
    if (photos.length > 0) {
      return window.confirm(`${pluralize(photos.length, 'Foto', 'Fotos')} verwerfen?`);
    }
    if (description.trim()) {
      return window.confirm('Beschreibung verwerfen?');
    }
    return true;
  }, [description, photos.length]);

  const { registerLayer, leaveBack, leaveReplace } = useQuickCaptureBack({
    dirty: photos.length > 0 || !!description.trim(),
    confirmDiscard,
    navigate,
  });

  const { submit, loading, recovery } = useCreateBin(activeLocation?.id ?? null, ({ id }) => {
    // Persist only after the server accepted the bin and its photos/analysis
    // were queued, scoped to this user and active location.
    commitArea(savedAreaRef.current);
    if (saveNextRef.current) {
      saveNextRef.current = false;
      // Same camera session, next box: clear the collected photos and text.
      clearPhotos();
      setDescription('');
      setStartedAt(new Date());
      setViewingPhotoId(null);
      setView('camera');
      return;
    }
    leaveReplace(`/bin/${id}`);
  });

  const hasCamera = !!navigator.mediaDevices?.getUserMedia;
  const aiConfigured = aiEnabled && !!aiSettings && !demoMode;
  const canTranscribe =
    aiConfigured && settingsSupportsTranscription(aiSettings) && isRecordingSupported();

  useWarnOnUnload(photos.length > 0 || !!description.trim());
  useEffect(() => cleanup, [cleanup]);
  // Release the lens while finishing or recording audio. Flip starts its own stream.
  // biome-ignore lint/correctness/useExhaustiveDependencies: changing facing mode must not restart a second time
  useEffect(() => {
    if (view === 'finish') stopCamera();
    else if (hasCamera) void startCamera();
  }, [hasCamera, view, stopCamera]);

  // Deleting the last photo returns to the live camera and closes any viewer.
  useEffect(() => {
    if (photos.length === 0) {
      setViewingPhotoId(null);
      setView('camera');
    }
  }, [photos.length]);

  const viewingPhoto = viewingPhotoId
    ? photos.find((photo) => photo.id === viewingPhotoId) ?? photos[0] ?? null
    : null;
  const remaining = Math.max(0, MAX_AI_PHOTOS - photos.length - pendingCaptures);
  const busy = loading || voiceBusy;
  const canSave =
    photos.length > 0 &&
    pendingCaptures === 0 &&
    !busy &&
    !settingsLoading &&
    !loadError &&
    !preferencesLoading &&
    !areasLoading &&
    !!activeLocation?.id;

  const handleClose = useCallback(() => {
    if (loading) return;
    if (!confirmDiscard()) return;
    leaveBack();
  }, [confirmDiscard, leaveBack, loading]);

  const handleManualCreate = useCallback(() => {
    if (loading) return;
    if (!confirmDiscard()) return;
    leaveReplace('/new-bin');
  }, [confirmDiscard, leaveReplace, loading]);

  const handleGallery = useCallback(() => {
    if (remaining <= 0 || busy) return;
    fileInputRef.current?.click();
  }, [busy, remaining]);

  const handleFileInput = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files || files.length === 0) return;
      if (files.length > remaining) {
        window.alert(`Wähle bis zu ${remaining} weitere Fotos für diese ${t.bin} aus.`);
      } else {
        importFiles(Array.from(files));
        if (!isStreaming) setView('finish');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    [importFiles, isStreaming, remaining, t.bin],
  );

  const handleAddAnother = useCallback(() => {
    if (busy) return;
    if (!hasCamera) return handleGallery();
    setViewingPhotoId(null);
    setView('camera');
  }, [busy, hasCamera, handleGallery]);

  const handleBackToCamera = useCallback(() => {
    if (busy) return;
    setViewingPhotoId(null);
    setView('camera');
  }, [busy]);

  const handleViewPhoto = useCallback((photoId: string) => {
    setViewingPhotoId(photoId);
  }, []);

  const handleDeletePhoto = useCallback(
    (photoId: string) => {
      if (busy || pendingCaptures > 0) return;
      removePhoto(photoId);
    },
    [busy, pendingCaptures, removePhoto],
  );

  const backToCameraRef = useRef(handleBackToCamera);
  backToCameraRef.current = handleBackToCamera;
  const finishBackActive = view === 'finish' && !recovery;
  const viewerBackActive = !!viewingPhoto && !recovery;
  useEffect(() => {
    if (!finishBackActive) return;
    return registerLayer(() => backToCameraRef.current());
  }, [finishBackActive, registerLayer]);
  useEffect(() => {
    if (!viewerBackActive) return;
    return registerLayer(() => setViewingPhotoId(null));
  }, [registerLayer, viewerBackActive]);

  const handleMoreOptions = useCallback(() => {
    if (busy || areasLoading || photos.length === 0) return;
    setCapturedPhotos(toCaptureFiles(photos));
    setCapturedReturnTarget('bin-create');
    leaveReplace('/new-bin', {
      state: {
        captureDescription: description,
        ...(areaId && { captureAreaId: areaId }),
      },
    });
  }, [areaId, areasLoading, busy, description, leaveReplace, photos]);

  const handleSave = useCallback(
    (andNext = false) => {
      if (!canSave) return;
      saveNextRef.current = andNext;
      savedAreaRef.current = areaId;
      void submit(
        buildQuickCaptureFormData({
          photos,
          description,
          binLabel: t.Bin,
          startedAt,
          aiConfigured,
          areaId,
        }),
      );
    },
    [aiConfigured, areaId, canSave, description, photos, startedAt, submit, t.Bin],
  );

  const iconButtonClass = cn(
    focusRing,
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/60 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
  );

  const qrEnabled =
    isStreaming && photos.length === 0 && !description.trim() && !pendingCaptures && !viewingPhotoId;

  return (
    <CaptureBackContext.Provider value={registerLayer}>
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
      ) : view === 'finish' ? (
        <CaptureFinishView
          photos={photos}
          description={description}
          onDescriptionChange={setDescription}
          onVoiceBusyChange={setVoiceBusy}
          canRecord={canTranscribe}
          loading={loading}
          busy={busy}
          canSave={canSave}
          aiConfigured={aiConfigured}
          remaining={remaining}
          locationId={activeLocation?.id}
          areaId={areaId}
          areas={areas}
          areaDisabled={areasLoading}
          loadError={loadError}
          onRetry={() => {
            if (areaList.loadFailed) areaList.retry();
            if (aiFailed) retryAi();
          }}
          onAreaChange={setAreaId}
          onAreaCreated={handleAreaCreated}
          onBack={handleBackToCamera}
          onClose={handleClose}
          onGallery={handleGallery}
          onAddAnother={handleAddAnother}
          onMoreOptions={handleMoreOptions}
          onSave={() => handleSave(false)}
          onSaveAndNext={() => handleSave(true)}
          onViewPhoto={handleViewPhoto}
          onDeletePhoto={handleDeletePhoto}
        />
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
              {activeLocation?.name}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleGallery}
                disabled={remaining <= 0 || loading}
                aria-label="Fotogalerie öffnen"
                className={iconButtonClass}
              >
                <Images className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleManualCreate}
                disabled={loading}
                aria-label="Manuell erstellen"
                className={iconButtonClass}
              >
                <SquarePen className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          <CaptureQrHint videoRef={videoRef} enabled={qrEnabled} />

          {!isStreaming && (
            <CameraStartScreen
              hasCamera={hasCamera}
              starting={hasCamera && !error}
              error={error}
              onStart={() => void startCamera()}
              onCancel={photos.length > 0 ? () => setView('finish') : handleClose}
              cancelLabel={photos.length > 0 ? 'Zurück' : undefined}
            />
          )}

          {isStreaming && (
            <div
              className="animate-fade-in pointer-events-none relative z-20 mt-auto bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pt-8 [&_button]:pointer-events-auto"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
            >
              {pendingCaptures > 0 && (
                <output className="mb-2 block text-center text-[12px] text-white/70">
                  Foto wird aufgenommen…
                </output>
              )}

              {photos.length === 0 && !description.trim() && (
                <div className="mb-3 flex flex-col items-center gap-2">
                  <p className="camera-instruction rounded-full bg-black/55 px-3 py-1 text-xs text-white motion-safe:transition-opacity">
                    Foto aufnehmen oder QR-Code antippen
                  </p>
                </div>
              )}

              {photos.length > 0 && (
                <CapturedPhotoStrip
                  photos={photos}
                  onView={handleViewPhoto}
                  onDelete={handleDeletePhoto}
                  disabled={loading || pendingCaptures > 0}
                  className="mb-1"
                />
              )}

              <div className="flex items-center justify-between gap-2 px-1">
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
                  onClick={() => {
                    haptic();
                    capture();
                  }}
                  showAccentRing={photos.length === 0}
                />

                {photos.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setView('finish')}
                    disabled={pendingCaptures > 0 || loading}
                    aria-label={`${pluralize(photos.length, 'Foto', 'Fotos')} fertig`}
                    className={cn(
                      focusRing,
                      'flex h-11 min-w-14 shrink-0 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3 text-white shadow-sm transition-[transform,opacity] hover:bg-[var(--accent-hover)] active:scale-95 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
                    )}
                  >
                    <Check className="h-5 w-5" aria-hidden="true" strokeWidth={2.5} />
                    <span className="text-[14px] font-bold leading-none tabular-nums" aria-hidden="true">
                      {photos.length}
                    </span>
                  </button>
                ) : (
                  <span className="h-11 w-14 shrink-0" aria-hidden="true" />
                )}
              </div>
            </div>
          )}
        </>
      )}
      {!recovery && viewingPhoto && (
        <CapturedPhotoViewer
          photos={photos}
          initialPhotoId={viewingPhoto.id}
          onClose={() => setViewingPhotoId(null)}
          onDelete={handleDeletePhoto}
          disabled={busy || pendingCaptures > 0}
        />
      )}
    </div>
    </CaptureBackContext.Provider>
  );
}
