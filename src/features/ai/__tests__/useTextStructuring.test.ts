import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

import { ApiError, apiFetch } from '@/lib/api';
import { mapAiError } from '../aiErrors';
import { structureTextItems, useTextStructuring } from '../useTextStructuring';

const mockApiFetch = vi.mocked(apiFetch);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('structureTextItems', () => {
  it('sends text to API and returns items', async () => {
    mockApiFetch.mockResolvedValue({ items: ['Socks (x3)', 'Winter jacket'] });

    const result = await structureTextItems({ text: 'three pairs of socks and a winter jacket' });

    expect(result).toEqual(['Socks (x3)', 'Winter jacket']);
    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/structure-text', {
      method: 'POST',
      body: {
        text: 'three pairs of socks and a winter jacket',
        mode: 'items',
        context: undefined,
        locationId: undefined,
      },
    });
  });

  it('passes context and locationId', async () => {
    mockApiFetch.mockResolvedValue({ items: ['Hammer'] });

    await structureTextItems({
      text: 'a hammer',
      context: { binName: 'Tools', existingItems: ['Wrench'] },
      locationId: 'loc-1',
    });

    expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/structure-text', {
      method: 'POST',
      body: {
        text: 'a hammer',
        mode: 'items',
        context: { binName: 'Tools', existingItems: ['Wrench'] },
        locationId: 'loc-1',
      },
    });
  });
});

describe('mapAiError (structure fallback)', () => {
  it('maps 422 to API key message', () => {
    expect(mapAiError(new ApiError(422, 'fail'), 'Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung')).toBe('Ungültiger API-Schlüssel oder ungültiges Modell – prüfe Einstellungen > KI');
  });

  it('maps 429 to rate limit message', () => {
    expect(mapAiError(new ApiError(429, 'fail'), 'Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung')).toBe('KI-Anbieter begrenzt Anfragen – warte einen Moment und versuch es noch einmal');
  });

  it('maps 502 to provider error message', () => {
    expect(mapAiError(new ApiError(502, 'fail'), 'Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung')).toBe('Dein KI-Anbieter hat einen Fehler zurückgegeben – prüfe deine Einstellungen');
  });

  it('maps unknown error to generic message', () => {
    expect(mapAiError(new TypeError('oops'), 'Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung')).toBe('Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung');
  });

  it('maps 422 VALIDATION_ERROR to actual message', () => {
    expect(mapAiError(new ApiError(422, 'text must be 5000 characters or less', 'VALIDATION_ERROR'), 'Gegenstände konnten nicht extrahiert werden – versuch es mit einer anderen Beschreibung')).toBe('text must be 5000 characters or less');
  });
});

describe('useTextStructuring', () => {
  it('structures text and returns items', async () => {
    mockApiFetch.mockResolvedValue({ items: ['Tape', 'Scissors'] });

    const { result } = renderHook(() => useTextStructuring());

    expect(result.current.isStructuring).toBe(false);
    expect(result.current.structuredItems).toBeNull();

    await act(async () => {
      await result.current.structure({ text: 'tape and scissors' });
    });

    expect(result.current.isStructuring).toBe(false);
    expect(result.current.structuredItems).toEqual(['Tape', 'Scissors']);
    expect(result.current.error).toBeNull();
  });

  it('sets error on failure', async () => {
    mockApiFetch.mockRejectedValue(new ApiError(502, 'Bad gateway'));

    const { result } = renderHook(() => useTextStructuring());

    await act(async () => {
      await result.current.structure({ text: 'some items' });
    });

    expect(result.current.error).toBe('Dein KI-Anbieter hat einen Fehler zurückgegeben – prüfe deine Einstellungen');
    expect(result.current.structuredItems).toBeNull();
  });

  it('clearStructured resets state', async () => {
    mockApiFetch.mockResolvedValue({ items: ['Item'] });

    const { result } = renderHook(() => useTextStructuring());

    await act(async () => {
      await result.current.structure({ text: 'an item' });
    });

    expect(result.current.structuredItems).toEqual(['Item']);

    act(() => {
      result.current.clearStructured();
    });

    expect(result.current.structuredItems).toBeNull();
    expect(result.current.error).toBeNull();
  });
});
