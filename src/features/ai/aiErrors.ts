import { ApiError } from '@/lib/api';

/**
 * Map AI-related API errors to user-friendly messages.
 * @param err  The caught error.
 * @param fallback  Message shown for non-API errors.
 */
export function mapAiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === 'AI_CREDITS_EXHAUSTED') return err.message;
    if (err.code === 'AI_RATE_LIMITED') return 'Zu viele KI-Anfragen – versuch es gleich noch einmal';
    if (err.code === 'VALIDATION_ERROR') return err.message;
    switch (err.status) {
      case 422: return 'Ungültiger API-Schlüssel oder ungültiges Modell – prüfe Einstellungen > KI';
      case 429: return 'KI-Anbieter begrenzt Anfragen – warte einen Moment und versuch es noch einmal';
      case 502: return 'Dein KI-Anbieter hat einen Fehler zurückgegeben – prüfe deine Einstellungen';
      default: return err.message;
    }
  }
  return fallback;
}
