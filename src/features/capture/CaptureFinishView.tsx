import { ArrowLeft, Camera, Images, Sparkles, X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { AreaPicker } from '@/features/areas/AreaPicker';
import { PhotoDescription } from '@/features/photos/PhotoDescription';
import { useTerminology } from '@/lib/terminology';
import { cn, focusRing, pluralize } from '@/lib/utils';
import type { Area } from '@/types';
import { CapturedPhotoGallery } from './CapturedPhotoGallery';
import type { CapturedPhoto } from './useCapture';
import { useRevealFocusedField, useVisualViewportFrame } from './useCaptureViewport';
import './captureFinishView.css';

interface CaptureFinishViewProps {
  photos: CapturedPhoto[];
  description: string;
  onDescriptionChange: (value: string) => void;
  onVoiceBusyChange: (busy: boolean) => void;
  canRecord: boolean;
  loading: boolean;
  busy: boolean;
  canSave: boolean;
  aiConfigured: boolean;
  remaining: number;
  locationId?: string;
  areaId: string | null;
  areas?: Area[];
  areaDisabled?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  onAreaChange: (areaId: string | null) => void;
  onAreaCreated?: (area: Area) => void;
  onBack: () => void;
  onClose: () => void;
  onGallery: () => void;
  onAddAnother: () => void;
  onMoreOptions: () => void;
  onSave: () => void;
  onSaveAndNext: () => void;
  onViewPhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
}

const headerButtonClass = cn(
  focusRing,
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/90 transition-colors hover:bg-white/20 hover:text-white focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40',
);

/** Compact completion sheet opened from the camera check mark. */
export function CaptureFinishView({
  photos,
  description,
  onDescriptionChange,
  onVoiceBusyChange,
  canRecord,
  loading,
  busy,
  canSave,
  aiConfigured,
  remaining,
  locationId,
  areaId,
  areas,
  areaDisabled,
  loadError,
  onRetry,
  onAreaChange,
  onAreaCreated,
  onBack,
  onClose,
  onGallery,
  onAddAnother,
  onMoreOptions,
  onSave,
  onSaveAndNext,
  onViewPhoto,
  onDeletePhoto,
}: CaptureFinishViewProps) {
  const t = useTerminology();
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  useVisualViewportFrame(rootRef);
  useRevealFocusedField(scrollerRef);

  return (
    <div
      ref={rootRef}
      className="capture-finish camera-review z-20 flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0e0e11]"
    >
      <header
        className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0.5rem))' }}
      >
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          aria-label="Zurück zur Kamera"
          className={headerButtonClass}
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-[12px] font-medium tracking-wide text-white/90"
        >
          {pluralize(photos.length, 'Foto', 'Fotos')}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onGallery}
            disabled={remaining <= 0 || busy}
            aria-label="Fotogalerie öffnen"
            className={headerButtonClass}
          >
            <Images className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Schließen"
            className={headerButtonClass}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        ref={scrollerRef}
        className="capture-finish__scroll flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 pt-2"
      >
        <CapturedPhotoGallery
          photos={photos}
          onView={onViewPhoto}
          onDelete={onDeletePhoto}
          disabled={busy}
          className="mx-auto w-full max-w-xl"
        />

        <div className="capture-finish__controls mx-auto mt-auto w-full max-w-xl shrink-0 space-y-2.5">
          {loadError && (
            <div role="alert" className="text-sm">
              {loadError} konnten nicht geladen werden.{' '}
              <button type="button" className="underline" onClick={onRetry}>Erneut versuchen</button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || remaining <= 0}
              onClick={onAddAnother}
              className="min-h-11 flex-1 gap-1.5 whitespace-nowrap px-2 text-[12px] sm:text-[13px]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Weiteres Foto
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || areaDisabled}
              onClick={onMoreOptions}
              className="min-h-11 whitespace-nowrap px-2 text-[12px] sm:text-[13px]"
            >
              Weitere Optionen
            </Button>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
              Wo steht die {t.Bin}?
            </span>
            <AreaPicker
              locationId={locationId}
              value={areaId}
              areas={areas}
              onChange={onAreaChange}
              onAreaCreated={onAreaCreated}
              disabled={busy || areaDisabled}
              menuClassName="dark"
            />
          </div>

          <PhotoDescription
            compact
            id="quick-capture-description"
            value={description}
            onChange={onDescriptionChange}
            onBusyChange={onVoiceBusyChange}
            canRecord={canRecord}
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

          <div className="space-y-2">
            <Button
              type="button"
              disabled={!canSave}
              onClick={onSave}
              className="min-h-12 w-full text-[15px]"
            >
              {loading ? 'Wird gespeichert…' : 'Speichern'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!canSave}
              onClick={onSaveAndNext}
              className="min-h-11 w-full text-[13px]"
            >
              Speichern und nächste Kiste
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
