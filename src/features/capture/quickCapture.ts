import type { BinCreateFormData } from '@/features/bins/BinCreateForm';
import { backgroundRequest } from '@/features/bins/createBinWithPhotos';
import type { CapturedPhoto } from './useCapture';

/** Name used for quick-capture snapshots before AI (if any) renames the bin. */
export function formatQuickCaptureName(binLabel: string, date: Date): string {
  return `${binLabel} · ${date.toLocaleString('de-DE', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function toCaptureFiles(photos: CapturedPhoto[]): File[] {
  return photos.map((photo, index) =>
    photo.blob instanceof File
      ? photo.blob
      : new File([photo.blob], `capture-${index + 1}.jpg`, { type: 'image/jpeg' }),
  );
}

interface QuickCaptureFormInput {
  photos: CapturedPhoto[];
  description: string;
  binLabel: string;
  startedAt: Date;
  aiConfigured: boolean;
  areaId?: string | null;
}

/**
 * Build the single-bin create payload for quick capture.
 *
 * With AI configured, the description stays on the bin as notes (the background
 * worker requires the bin notes to end with the user text) and the background
 * request asks it to rename/fill the bin. Without AI, the snapshot keeps the
 * description as notes and never sends anything to AI.
 */
export function buildQuickCaptureFormData({
  photos,
  description,
  binLabel,
  startedAt,
  aiConfigured,
  areaId = null,
}: QuickCaptureFormInput): BinCreateFormData {
  const notes = description.trim();
  return {
    ...(aiConfigured && { background: backgroundRequest(true, notes) }),
    name: formatQuickCaptureName(binLabel, startedAt),
    items: [],
    notes,
    tags: [],
    areaId,
    icon: '',
    color: '',
    cardStyle: '',
    visibility: 'location',
    customFields: {},
    photos: toCaptureFiles(photos),
  };
}
