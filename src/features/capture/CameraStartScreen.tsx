import { Camera } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface CameraStartScreenProps {
  hasCamera: boolean;
  starting?: boolean;
  error: string | null;
  onStart: () => void;
  onCancel: () => void;
  /** Overrides the secondary action label ("Zurück" / "Abbrechen") when collected photos give it a different meaning. */
  cancelLabel?: string;
  /** Slot rendered below the start button on the ready branch (e.g. TourLauncher). */
  readyExtras?: ReactNode;
}

export function CameraStartScreen({
  hasCamera,
  starting,
  error,
  onStart,
  onCancel,
  cancelLabel,
  readyExtras,
}: CameraStartScreenProps) {
  const backLabel = cancelLabel ?? 'Zurück';
  const cancelStartLabel = cancelLabel ?? 'Abbrechen';
  return (
    <div className="absolute inset-0 z-20 bg-[var(--bg-base)] flex flex-col items-center justify-center gap-5 px-6">
      {!hasCamera ? (
        <>
          <Camera className="h-16 w-16 text-[var(--text-tertiary)]" />
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)] text-center">
            Kamera nicht verfügbar
          </h2>
          <p className="text-[14px] text-[var(--text-secondary)] text-center max-w-sm">
            Dein Browser unterstützt keinen Kamerazugriff. Stelle sicher, dass du HTTPS verwendest.
          </p>
          <Button variant="outline" onClick={onCancel}>
            {backLabel}
          </Button>
        </>
      ) : error ? (
        <>
          <Camera className="h-16 w-16 text-[var(--destructive)] opacity-60" />
          <p className="text-[15px] text-[var(--text-primary)] text-center max-w-sm font-medium">
            {error}
          </p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onCancel}>
              {backLabel}
            </Button>
            <Button onClick={onStart}>Erneut versuchen</Button>
          </div>
        </>
      ) : starting ? (
        <>
          <output>Kamera wird gestartet…</output>
          <Button variant="outline" onClick={onCancel}>{cancelStartLabel}</Button>
        </>
      ) : (
        <>
          <Camera className="h-16 w-16 text-[var(--accent)] opacity-80" />
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            Bereit zum Aufnehmen
          </h2>
          <p className="text-[14px] text-[var(--text-secondary)] text-center max-w-sm">
            Tippe unten, um die Kamera zu starten und Fotos aufzunehmen.
          </p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onCancel}>
              {cancelStartLabel}
            </Button>
            <Button onClick={onStart}>Kamera starten</Button>
          </div>
          {readyExtras}
        </>
      )}
    </div>
  );
}
