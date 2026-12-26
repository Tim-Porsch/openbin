import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, message: string, code?: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
    }
  }
  return { apiFetch: vi.fn(), ApiError };
});

import { ApiError } from '@/lib/api';
import { mapAiError } from '../aiErrors';

describe('mapAiError (command fallback)', () => {
  it('maps 422 to API key message', () => {
    expect(mapAiError(new ApiError(422, 'fail'), 'Befehl konnte nicht verstanden werden – versuch es anders zu formulieren')).toBe('Ungültiger API-Schlüssel oder ungültiges Modell – prüfe Einstellungen > KI');
  });

  it('maps 429 to rate limit message', () => {
    expect(mapAiError(new ApiError(429, 'fail'), 'Befehl konnte nicht verstanden werden – versuch es anders zu formulieren')).toBe('KI-Anbieter begrenzt Anfragen – warte einen Moment und versuch es noch einmal');
  });

  it('maps 502 to provider error message', () => {
    expect(mapAiError(new ApiError(502, 'fail'), 'Befehl konnte nicht verstanden werden – versuch es anders zu formulieren')).toBe('Dein KI-Anbieter hat einen Fehler zurückgegeben – prüfe deine Einstellungen');
  });

  it('maps unknown error to generic message', () => {
    expect(mapAiError(new TypeError('oops'), 'Befehl konnte nicht verstanden werden – versuch es anders zu formulieren')).toBe('Befehl konnte nicht verstanden werden – versuch es anders zu formulieren');
  });

  it('maps 422 VALIDATION_ERROR to actual message', () => {
    expect(mapAiError(new ApiError(422, 'text must be 5000 characters or less', 'VALIDATION_ERROR'), 'Befehl konnte nicht verstanden werden – versuch es anders zu formulieren')).toBe('text must be 5000 characters or less');
  });
});
