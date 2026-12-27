import { Check, Images, MessageSquarePlus, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MAX_AI_PHOTOS } from '@/features/ai/aiConstants';
import { TourLauncher } from '@/features/tour/TourLauncher';
import { useTerminology } from '@/lib/terminology';
import { cn, focusRing, pluralize } from '@/lib/utils';
import { CameraStartScreen } from './CameraStartScreen';
import { setCapturedPhotos, setCapturedReturnTarget } from './capturedPhotos';
import { FirstRunCoachmark, HelpButton } from './guidance/CameraGuidance';
import { ShutterButton } from './ShutterButton';
import { ThumbnailItem } from './ThumbnailItem';
import { useCaptureGrouping } from './useCaptureGrouping';
import { Viewfinder } from './Viewfinder';

function viewfinderHint(binLabel: string, currentGroup: number, photosInCurrentGroup: number): string {
  if (currentGroup === 0 && photosInCurrentGroup === 0) return 'Tippe auf den Auslöser, um aufzunehmen';
  if (currentGroup === 0 && photosInCurrentGroup > 0) return `Weiterfotografieren – gleiche ${binLabel}`;
  if (currentGroup > 0 && photosInCurrentGroup === 0) return `Neue ${binLabel} – zielen & aufnehmen`;
  return 'Fertig, wenn du alles aufgenommen hast';
}

interface InventoryCapture {
  title?: string;
  existing?: number;
  allowDescription?: boolean;
  onDone: (files: File[], addDescription?: boolean) => void;
  onCancel: () => void;
}

export function CapturePageBulkGroup({ inventory, batch }: { inventory?: InventoryCapture; batch?: boolean }) {
  const navigate = useNavigate();
  const t = useTerminology();
  const {
    videoRef,
    pendingCaptures,
    isStreaming,
    error,
    photos,
    currentGroup,
    photosInCurrentGroup,
    groups,
    importFiles,
    capture,
    nextGroup,
    removePhoto,
    startCamera,
    cleanup,
  } = useCaptureGrouping();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const remaining = MAX_AI_PHOTOS - (inventory?.existing ?? 0) - photosInCurrentGroup - pendingCaptures;
  const canFinish = photos.length > 0 && pendingCaptures === 0;
  const hasCamera = !!navigator.mediaDevices?.getUserMedia;
  useEffect(() => {
    if (hasCamera) void startCamera();
    return cleanup;
  }, [hasCamera, startCamera, cleanup]);

  function handleClose() {
    if (photos.length > 0) {
      const ok = window.confirm(`${pluralize(photos.length, 'Foto', 'Fotos')} verwerfen?`);
      if (!ok) return;
    }
    if (inventory) return inventory.onCancel();
    navigate(-1);
  }

  function handleLibrary() {
    fileInputRef.current?.click();
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (files.length > remaining) {
      window.alert(`Wähle bis zu ${remaining} weitere Fotos für diese ${t.bin} aus.`);
    } else {
      if (inventory && !isStreaming) inventory.onDone(Array.from(files));
      else importFiles(Array.from(files));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleDone(addDescription = false) {
    if (!canFinish) return;
    const files: File[] = [];
    const groupIds: number[] = [];
    photos.forEach((p, i) => {
      files.push(inventory && p.blob instanceof File ? p.blob : new File([p.blob], `capture-${i + 1}.jpg`, { type: 'image/jpeg' }));
      groupIds.push(p.groupId ?? currentGroup);
    });
    if (inventory) return inventory.onDone(files, addDescription);
    setCapturedPhotos(files, groupIds);
    setCapturedReturnTarget('bin-create');
    if (batch) return navigate('/new-bin', { replace: true });
    navigate(-1);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      {/* Always rendered so videoRef is available when startCamera fires */}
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
      {inventory && !isStreaming && (!hasCamera || error) && (
        <button type="button" className="absolute bottom-12 z-30 self-center text-[var(--accent)] py-3" onClick={handleLibrary}>
          Fotos auswählen
        </button>
      )}
      {!isStreaming && (
        <CameraStartScreen
          hasCamera={hasCamera}
          starting
          error={error}
          onStart={() => startCamera()}
          onCancel={handleClose}
        />
      )}

      {!inventory && <FirstRunCoachmark isStreaming={isStreaming} />}

      {isStreaming && (
        <>
          {/* Top bar */}
          <div
            className="relative z-10 flex items-center justify-between px-3 py-2 bg-black/50"
            style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0.5rem))' }}
          >
            <button
              type="button"
              onClick={handleClose}
              className={cn(
                focusRing,
                'h-8 w-8 flex items-center justify-center text-white/90 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
              )}
              aria-label="Schließen"
            >
              <X className="h-5 w-5" />
            </button>

            <div
              aria-live="polite"
              className="text-[11px] font-medium text-white/90 tracking-wide"
            >
              {inventory ? inventory.title ?? 'Inventar aktualisieren' : `${t.Bin} #${currentGroup + 1}`} · {pluralize(photosInCurrentGroup + (inventory?.existing ?? 0), 'Foto', 'Fotos')}
            </div>

            <div className="flex items-center gap-2">
              {!inventory && <TourLauncher tourId="create-ai" />}
              {!inventory && <HelpButton className="bg-transparent hover:bg-white/10" />}
              <button
                type="button"
                disabled={remaining <= 0}
                onClick={handleLibrary}
                className={cn(
                  focusRing,
                  'h-8 w-8 flex items-center justify-center text-white/90 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                )}
                aria-label="Fotogalerie öffnen"
              >
                <Images className="h-5 w-5" />
              </button>
            </div>
          </div>

          <Viewfinder hint={inventory ? (remaining ? 'Zeige den gesamten Inhalt aus verschiedenen Winkeln' : 'Tippe auf Fertig, um fortzufahren') : remaining <= 0
            ? `Limit von ${MAX_AI_PHOTOS} Fotos erreicht – Fertig oder nächste ${t.Bin}`
            : viewfinderHint(t.bin, currentGroup, photosInCurrentGroup)} />

          {/* Photo strip */}
          <div
            className="relative z-10 bg-black/50 overflow-x-auto overflow-y-hidden"
            style={{ minHeight: 56 }}
          >
            {photos.length === 0 ? (
              <div className="px-3 py-3 text-[12px] text-white/40 italic">
                Noch keine Fotos
              </div>
            ) : (
              /* Outer wrapper is <div> not <ul>: groups are visual clusters; only photo <li>s are listitems */
              <div className="flex items-center gap-0 px-3 py-2">
                {groups.map((group, groupIdx) => (
                  <div key={group.id} className="flex items-center">
                    <ul className="flex items-center gap-[2px]">
                      {group.photos.map((photo, photoIdx) => (
                        <ThumbnailItem
                          key={photo.id}
                          photo={photo}
                          groupIdx={groupIdx}
                          photoIdx={photoIdx}
                          onRemove={removePhoto}
                        />
                      ))}
                    </ul>
                    {groupIdx < groups.length - 1 && (
                      <div
                        data-testid={`group-divider-${group.id}-${groups[groupIdx + 1].id}`}
                        className="mx-1 h-9 w-[2px] rounded-[1px] bg-[var(--accent)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom controls */}
          <div
            className="relative z-10 flex items-center justify-between px-4 pt-2 pb-4 bg-black/50"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
          >
            <button
              type="button"
              disabled={!canFinish}
              onClick={() => handleDone()}
              aria-label="Fertig"
              className={cn(
                focusRing,
                'w-[54px] text-[13px] focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                !canFinish
                  ? 'font-medium text-white/35 cursor-not-allowed'
                  : 'font-semibold text-white hover:text-white/90',
              )}
            >
              Fertig
            </button>

            <ShutterButton
              disabled={remaining <= 0}
              onClick={capture}
              showAccentRing={photosInCurrentGroup === 0}
            />

            {inventory?.allowDescription ? (
              <button
                type="button"
                disabled={!canFinish}
                onClick={() => handleDone(true)}
                className={cn(focusRing, 'flex min-h-11 w-[54px] flex-col items-center justify-center gap-1 text-xs text-white disabled:opacity-35')}
              >
                <MessageSquarePlus className="size-5" />
                Beschreiben
              </button>
            ) : inventory ? <span className="w-[54px]" /> : <button
              type="button"
              disabled={photosInCurrentGroup === 0 || pendingCaptures > 0}
              onClick={nextGroup}
              data-tour="capture-grouping"
              aria-label={`Nächste ${t.Bin}`}
              className={cn(
                focusRing,
                'w-[54px] text-[9px] leading-[1.1] flex flex-col items-center gap-[1px] focus-visible:ring-offset-2 focus-visible:ring-offset-black',
                photosInCurrentGroup === 0
                  ? 'text-white/35 cursor-not-allowed'
                  : 'text-[var(--accent)] font-semibold hover:brightness-125',
              )}
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              <span>Nächste</span>
              <span>{t.Bin}</span>
            </button>}
          </div>
        </>
      )}
    </div>
  );
}
