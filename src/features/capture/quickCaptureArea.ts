import { STORAGE_KEYS } from '@/lib/storageKeys';

/** localStorage key scoped to one user and one location. */
export function quickCaptureAreaStorageKey(
  userId: string | null | undefined,
  locationId: string | null | undefined,
): string | null {
  if (!userId || !locationId) return null;
  return `${STORAGE_KEYS.QUICK_CAPTURE_AREA}:${encodeURIComponent(userId)}:${encodeURIComponent(locationId)}`;
}

/**
 * Read the last area explicitly saved from QuickCapture for this user+location.
 * Returns null for a missing, explicitly empty ("null"), or malformed entry.
 */
export function readRememberedQuickCaptureArea(
  userId: string | null | undefined,
  locationId: string | null | undefined,
): string | null {
  const key = quickCaptureAreaStorageKey(userId, locationId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === 'string' && parsed.length > 0 ? parsed : null;
    } catch {
      // Tolerate a plain id string written by older/custom clients.
      const trimmed = raw.trim();
      return trimmed && trimmed !== 'null' ? trimmed : null;
    }
  } catch {
    return null;
  }
}

/**
 * Persist the area chosen on a successful QuickCapture save. `null` is stored
 * deliberately so clearing the area overrides an earlier selection next time.
 */
export function rememberQuickCaptureArea(
  userId: string | null | undefined,
  locationId: string | null | undefined,
  areaId: string | null,
): void {
  const key = quickCaptureAreaStorageKey(userId, locationId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(areaId));
  } catch {
    // localStorage may be unavailable (private mode, quota); persistence is best-effort.
  }
}
