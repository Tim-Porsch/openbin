import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Area } from '@/types';
import {
  getCapturedReturnTarget,
  hasCapturedPhotos,
  setCapturedReturnTarget,
  takeCapturedPhotos,
} from '../capturedPhotos';
import {
  quickCaptureAreaStorageKey,
  rememberQuickCaptureArea,
} from '../quickCaptureArea';

type MockPhoto = {
  id: string;
  blob: Blob;
  thumbnailUrl: string;
  status: 'uploaded';
  groupId?: number;
};

const mocks = vi.hoisted(() => {
  const hook: {
    videoRef: { current: HTMLVideoElement | null };
    pendingCaptures: number;
    isStreaming: boolean;
    error: string | null;
    photos: Array<{
      id: string;
      blob: Blob;
      thumbnailUrl: string;
      status: 'uploaded';
      groupId?: number;
    }>;
    startCamera: ReturnType<typeof vi.fn>;
    stopCamera: ReturnType<typeof vi.fn>;
    flipCamera: ReturnType<typeof vi.fn>;
    cleanup: ReturnType<typeof vi.fn>;
    capture: ReturnType<typeof vi.fn>;
    importFiles: ReturnType<typeof vi.fn>;
    removePhoto: ReturnType<typeof vi.fn>;
    clearPhotos: ReturnType<typeof vi.fn>;
  } = {
    videoRef: { current: null },
    pendingCaptures: 0,
    isStreaming: true,
    error: null,
    photos: [],
    startCamera: vi.fn(async () => {}),
    stopCamera: vi.fn(),
    flipCamera: vi.fn(),
    cleanup: vi.fn(),
    capture: vi.fn(),
    importFiles: vi.fn(),
    removePhoto: vi.fn(),
    clearPhotos: vi.fn(),
  };

  hook.importFiles.mockImplementation((files: File[]) => {
    for (const file of files) {
      const id = `import-${hook.photos.length}`;
      hook.photos = [
        ...hook.photos,
        { id, blob: file, thumbnailUrl: `blob:${id}`, status: 'uploaded', groupId: 0 },
      ];
    }
  });
  hook.removePhoto.mockImplementation((id: string) => {
    hook.photos = hook.photos.filter((photo) => photo.id !== id);
  });
  hook.clearPhotos.mockImplementation(() => {
    hook.photos = [];
  });

  return {
    hook,
    navigate: vi.fn(),
    submit: vi.fn(),
    loading: false,
    recovery: null as React.ReactNode,
    aiEnabled: false,
    aiSettings: null as { provider: string; taskOverrides?: Record<string, unknown> } | null,
    demoMode: false,
    user: { id: 'u1' } as { id: string } | null,
    areas: [] as Area[],
    areasLoading: false,
    areasFailed: false,
    aiFailed: false,
    retry: vi.fn(),
    admin: true,
    recordingSupported: false,
    onComplete: null as ((bin: { id: string; name: string; icon: string; color: string }) => void) | null,
    qrHint: { enabled: false, videoRef: null as unknown },
  };
});

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/lib/usePermissions', () => ({ usePermissions: () => ({ canManageAreas: mocks.admin }) }));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

vi.mock('@/features/locations/useLocations', () => ({
  useActiveLocation: () => ({ id: 'loc-1', name: 'Home' }),
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ demoMode: mocks.demoMode, user: mocks.user }),
}));

vi.mock('@/features/ai/useAiSettings', () => ({
  useAiSettings: () => ({ settings: mocks.aiSettings, isLoading: false, loadFailed: mocks.aiFailed, retry: mocks.retry }),
}));

vi.mock('@/features/areas/useAreas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/areas/useAreas')>();
  return {
    ...actual,
    useAreaList: () => ({
      areas: mocks.areas,
      areaTree: [],
      unassignedCount: 0,
      isLoading: mocks.areasLoading,
      loadFailed: mocks.areasFailed,
      retry: mocks.retry,
    }),
  };
});

vi.mock('@/lib/aiToggle', () => ({
  useAiEnabled: () => ({ aiEnabled: mocks.aiEnabled }),
}));

vi.mock('@/lib/audioRecorder', () => ({
  isRecordingSupported: () => mocks.recordingSupported,
  startRecording: vi.fn(),
}));

vi.mock('../useCaptureGrouping', () => ({
  useCaptureGrouping: () => mocks.hook,
}));

vi.mock('@/features/bins/useCreateBin', () => ({
  useCreateBin: (
    _locationId: string | null,
    onComplete: (bin: { id: string; name: string; icon: string; color: string }) => void,
  ) => {
    mocks.onComplete = onComplete;
    return { submit: mocks.submit, loading: mocks.loading, recovery: mocks.recovery };
  },
}));

vi.mock('@/features/qrcode/CaptureQrHint', () => ({
  CaptureQrHint: (props: { videoRef: unknown; enabled: boolean }) => {
    mocks.qrHint.enabled = props.enabled;
    mocks.qrHint.videoRef = props.videoRef;
    return <div data-testid="qr-hint" data-enabled={String(props.enabled)} />;
  },
}));

import { QuickCapture } from '../QuickCapture';

function makePhoto(id: string): MockPhoto {
  return {
    id,
    blob: new Blob(['image'], { type: 'image/jpeg' }),
    thumbnailUrl: `blob:${id}`,
    status: 'uploaded',
    groupId: 0,
  };
}

function setPhotos(photos: MockPhoto[]) {
  mocks.hook.photos = photos;
}

function openFinish(count: number) {
  fireEvent.click(
    screen.getByRole('button', { name: `${count} ${count === 1 ? 'Foto' : 'Fotos'} fertig` }),
  );
}

function setCameraAvailable(available: boolean) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: available ? { getUserMedia: vi.fn() } : undefined,
  });
}

beforeEach(() => {
  mocks.navigate.mockReset();
  mocks.submit.mockReset().mockResolvedValue(undefined);
  mocks.loading = false;
  mocks.recovery = null;
  mocks.aiEnabled = false;
  mocks.aiSettings = null;
  mocks.demoMode = false;
  mocks.user = { id: 'u1' };
  mocks.areas = [];
  mocks.areasLoading = false;
  mocks.areasFailed = false;
  mocks.aiFailed = false;
  mocks.admin = true;
  mocks.recordingSupported = false;
  mocks.onComplete = null;
  mocks.qrHint = { enabled: false, videoRef: null };

  mocks.hook.pendingCaptures = 0;
  mocks.hook.isStreaming = true;
  mocks.hook.error = null;
  mocks.hook.photos = [];
  mocks.hook.startCamera.mockClear();
  mocks.hook.stopCamera.mockClear();
  mocks.hook.flipCamera.mockClear();
  mocks.hook.cleanup.mockClear();
  mocks.hook.capture.mockClear();
  mocks.hook.importFiles.mockClear();
  mocks.hook.removePhoto.mockClear();
  mocks.hook.clearPhotos.mockClear();

  setCameraAvailable(true);
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  takeCapturedPhotos();
  setCapturedReturnTarget(null);
  Object.defineProperty(window, 'confirm', {
    configurable: true,
    value: vi.fn(() => true),
  });
  Object.defineProperty(window, 'alert', {
    configurable: true,
    value: vi.fn(),
  });
});

describe('QuickCapture live multi-photo camera', () => {
  it('starts the camera and renders close, gallery, manual create, and shutter', () => {
    render(<QuickCapture />);

    expect(mocks.hook.startCamera).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fotogalerie öffnen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manuell erstellen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mehrere Kisten' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /fertig$/ })).toBeNull();
    expect(screen.getByTestId('qr-hint').getAttribute('data-enabled')).toBe('true');
  });

  it('sends manual create through its replace route without a legacy multi-bin entry', () => {
    render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Manuell erstellen' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/new-bin', { replace: true });
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('stays on the live camera immediately after the shutter and shows collected previews', () => {
    const { rerender } = render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Foto aufnehmen' }));
    expect(mocks.hook.capture).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(mocks.hook.stopCamera).not.toHaveBeenCalled();

    setPhotos([makePhoto('p1')]);
    rerender(<QuickCapture />);
    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mehrere Kisten' })).toBeNull();
    expect(screen.getByTestId('qr-hint').getAttribute('data-enabled')).toBe('false');
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Kamera wechseln' }));
    expect(mocks.hook.flipCamera).toHaveBeenCalledTimes(1);
  });

  it('shows the check mark with the collected count', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2'), makePhoto('p3')]);
    render(<QuickCapture />);

    const finish = screen.getByRole('button', { name: '3 Fotos fertig' });
    expect(within(finish).getByText('3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 3 ansehen' })).toBeTruthy();
  });

  it('keeps capturing live after a shutter tick updates the photo list', () => {
    const { rerender } = render(<QuickCapture />);
    const shutter = screen.getByRole('button', { name: 'Foto aufnehmen' });
    fireEvent.click(shutter);
    setPhotos([makePhoto('p1')]);
    rerender(<QuickCapture />);
    fireEvent.click(screen.getByRole('button', { name: 'Foto aufnehmen' }));
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    rerender(<QuickCapture />);

    expect(mocks.hook.capture).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: '2 Fotos fertig' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 2 ansehen' })).toBeTruthy();
    expect(mocks.hook.stopCamera).not.toHaveBeenCalled();
  });

  it('keeps the live camera entry focused when no photos are collected', () => {
    setPhotos([]);
    render(<QuickCapture />);
    expect(screen.queryByRole('button', { name: 'Mehrere Kisten' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.getByTestId('qr-hint').getAttribute('data-enabled')).toBe('true');
  });

  it('opens the finish view directly after gallery import without a camera and keeps back sensible', () => {
    setCameraAvailable(false);
    mocks.hook.isStreaming = false;
    const { container } = render(<QuickCapture />);
    const file = new File(['gallery'], 'gallery.jpg', { type: 'image/jpeg' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(screen.getByText('Kamera nicht verfügbar')).toBeTruthy();
    fireEvent.change(input, { target: { files: [file] } });

    expect(mocks.hook.importFiles).toHaveBeenCalledWith([file]);
    expect(
      screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Kamera' }));
    expect(screen.getByText('Kamera nicht verfügbar')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(
      screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
  });

  it('opens the finish view directly after gallery import when camera permission is denied', () => {
    mocks.hook.isStreaming = false;
    mocks.hook.error =
      'Kamerazugriff verweigert. Erlaube den Kamerazugriff in deinen Browsereinstellungen und versuche es erneut.';
    const { container } = render(<QuickCapture />);
    const files = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(screen.getByText(mocks.hook.error)).toBeTruthy();
    fireEvent.change(input, { target: { files } });

    expect(screen.getByText('2 Fotos')).toBeTruthy();
    expect(
      screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Weiteres Foto' }));
    expect(screen.getByText(mocks.hook.error)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.getByText('2 Fotos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 2 ansehen' })).toBeTruthy();
  });

  it('opens the finish view directly after gallery import while the stream is still starting', () => {
    mocks.hook.isStreaming = false;
    const { container } = render(<QuickCapture />);
    const file = new File(['gallery'], 'gallery.jpg', { type: 'image/jpeg' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(screen.getByText('Kamera wird gestartet…')).toBeTruthy();
    fireEvent.change(input, { target: { files: [file] } });

    expect(
      screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }),
    ).toBeTruthy();
    expect(screen.queryByText('Kamera wird gestartet…')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Kamera' }));
    expect(screen.getByText('Kamera wird gestartet…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Zurück' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.getByText('1 Foto')).toBeTruthy();
  });

  it('imports multiple gallery photos into the camera without leaving it', () => {
    const { container } = render(<QuickCapture />);
    const first = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'b.jpg', { type: 'image/jpeg' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(input.multiple).toBe(true);
    fireEvent.change(input, { target: { files: [first, second] } });

    expect(mocks.hook.importFiles).toHaveBeenCalledWith([first, second]);
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('rejects gallery selections above the remaining photo limit', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2'), makePhoto('p3'), makePhoto('p4')]);
    const { container } = render(<QuickCapture />);
    const files = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files } });

    expect(mocks.hook.importFiles).not.toHaveBeenCalled();
    expect(window.alert).toHaveBeenCalledWith(
      'Wähle bis zu 1 weitere Fotos für diese Kiste aus.',
    );
  });

  it('disables shutter and gallery at the per-bin limit but keeps finishing available', () => {
    setPhotos(['p1', 'p2', 'p3', 'p4', 'p5'].map(makePhoto));
    render(<QuickCapture />);

    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Fotogalerie öffnen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '5 Fotos fertig' })).toBeEnabled();
  });

  it('waits for a pending capture before finishing or deleting', () => {
    setPhotos([makePhoto('p1')]);
    mocks.hook.pendingCaptures = 1;
    render(<QuickCapture />);

    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Foto 1 löschen' })).toBeDisabled();
    expect(screen.getByText('Foto wird aufgenommen…')).toBeTruthy();
  });

  it('opens a viewer from a preview with delete and back without losing captures', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    const { rerender } = render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 ansehen' }));
    expect(screen.getByRole('dialog', { name: 'Foto 1 von 2' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nächstes Foto' }));
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p2',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Foto löschen' }));
    expect(mocks.hook.removePhoto).toHaveBeenCalledWith('p2');

    setPhotos([makePhoto('p1')]);
    rerender(<QuickCapture />);
    expect(screen.getByRole('dialog', { name: 'Foto 1 von 1' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    expect(mocks.hook.startCamera).toHaveBeenCalled();
  });

  it('deletes a preview directly from the strip', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 löschen' }));

    expect(mocks.hook.removePhoto).toHaveBeenCalledWith('p1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cleans up the camera stream on unmount', () => {
    const { unmount } = render(<QuickCapture />);
    unmount();
    expect(mocks.hook.cleanup).toHaveBeenCalledTimes(1);
  });

  it('handles a missing camera without starting a stream', () => {
    setCameraAvailable(false);
    mocks.hook.isStreaming = false;
    render(<QuickCapture />);

    expect(mocks.hook.startCamera).not.toHaveBeenCalled();
    expect(screen.getByText('Kamera nicht verfügbar')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fotogalerie öffnen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manuell erstellen' })).toBeTruthy();
  });

  it('confirms before closing with photos and cancels when declined', () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(mocks.navigate).not.toHaveBeenCalled();

    vi.mocked(window.confirm).mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(mocks.navigate).toHaveBeenCalledWith(-1);
  });
});

describe('QuickCapture completion view', () => {
  it('opens from the check mark with photos, add-more, description, and save actions', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    render(<QuickCapture />);

    openFinish(2);

    expect(mocks.hook.stopCamera).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Zurück zur Kamera' })).toBeTruthy();
    expect(screen.getByText('2 Fotos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 löschen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weiteres Foto' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Weitere Optionen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speichern und nächste Kiste' })).toBeTruthy();
    expect(
      screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }),
    ).toBeTruthy();
    expect(screen.queryByTestId('qr-hint')).toBeNull();
  });

  it('returns to the live camera with all photos and typed text preserved', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);

    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Kabel unterm Regal' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Kamera' }));
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
    expect(mocks.hook.startCamera).toHaveBeenCalledTimes(2);

    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(2);
    expect(
      (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
        .value,
    ).toBe('Kabel unterm Regal');
    expect(screen.getByText('2 Fotos')).toBeTruthy();
  });

  it('returns to the camera from Weiteres Foto and keeps text across add/delete', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);

    const textarea = screen.getByRole('textbox', {
      name: 'Inhalt beschreiben (optional)',
    }) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Kabel unterm Regal' } });

    fireEvent.click(screen.getByRole('button', { name: 'Weiteres Foto' }));
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();

    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(2);
    expect(
      (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
        .value,
    ).toBe('Kabel unterm Regal');

    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 löschen' }));
    expect(mocks.hook.removePhoto).toHaveBeenCalledWith('p2');
  });

  it('returns to camera when the last photo is deleted and preserves text for the next shot', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Nicht verlieren' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 löschen' }));
    expect(mocks.hook.removePhoto).toHaveBeenCalledWith('p1');
    setPhotos([]);
    rerender(<QuickCapture />);

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.getByTestId('qr-hint').getAttribute('data-enabled')).toBe('false');
    vi.mocked(window.confirm).mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(window.confirm).toHaveBeenCalledWith('Beschreibung verwerfen?');
    expect(mocks.navigate).not.toHaveBeenCalled();

    setPhotos([makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(1);
    expect(
      (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
        .value,
    ).toBe('Nicht verlieren');
  });

  it('can add gallery photos from the completion view without leaving it', () => {
    setPhotos([makePhoto('p1')]);
    const { container } = render(<QuickCapture />);
    openFinish(1);
    const first = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'b.jpg', { type: 'image/jpeg' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [first, second] } });

    expect(mocks.hook.importFiles).toHaveBeenCalledWith([first, second]);
    expect(screen.getByRole('button', { name: 'Zurück zur Kamera' })).toBeTruthy();
  });

  it('opens the viewer from the completion view and returns without losing photos', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    render(<QuickCapture />);
    openFinish(2);

    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 ansehen' }));
    expect(screen.getByRole('dialog', { name: 'Foto 2 von 2' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p2',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));

    expect(screen.getByText('2 Fotos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeTruthy();
  });

  it('saves a snapshot with notes and no AI when AI is not configured', () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: '  Router unterm Regal  ' },
    });
    expect(screen.getByText(/keine KI verwendet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sprachbeschreibung aufnehmen' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(mocks.submit).toHaveBeenCalledTimes(1);
    const payload = mocks.submit.mock.calls[0][0];
    expect(payload).toMatchObject({
      name: expect.stringMatching(/^Kiste · /),
      notes: 'Router unterm Regal',
      items: [],
      tags: [],
      visibility: 'location',
      photos: [expect.any(File)],
    });
    expect(payload.photos[0].name).toBe('capture-1.jpg');
    expect(payload.background).toBeUndefined();
  });

  it('saves in the background with explanation and mic transcription when AI is configured', () => {
    mocks.aiEnabled = true;
    mocks.aiSettings = { provider: 'openai' };
    mocks.recordingSupported = true;
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    expect(screen.getByText(/Name und Inhalt im Hintergrund/)).toBeTruthy();
    expect(screen.getByText(/an die KI gesendet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sprachbeschreibung aufnehmen' })).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Adapter darunter' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(mocks.submit).toHaveBeenCalledTimes(1);
    const payload = mocks.submit.mock.calls[0][0];
    expect(payload.notes).toBe('Adapter darunter');
    expect(payload.background).toMatchObject({
      rename: true,
      userText: 'Adapter darunter',
      photoIds: [],
    });
  });

  it('does not use AI or transcription in demo mode', () => {
    mocks.aiEnabled = true;
    mocks.aiSettings = { provider: 'openai' };
    mocks.recordingSupported = true;
    mocks.demoMode = true;
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    expect(screen.getByText(/keine KI verwendet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sprachbeschreibung aufnehmen' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit.mock.calls[0][0].background).toBeUndefined();
  });

  it('shows recovery actions instead of the finish form after a partial save', () => {
    mocks.recovery = (
      <div>
        <p>Kiste gespeichert, aber 1 Foto konnte nicht hochgeladen werden.</p>
        <button type="button">Upload wiederholen</button>
      </div>
    );
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);

    expect(screen.getByText(/konnte nicht hochgeladen werden/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload wiederholen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull();
  });

  it('hands off photos and description to the full form', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    render(<QuickCapture />);
    openFinish(2);
    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Beschreibung fürs Formular' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Weitere Optionen' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/new-bin', {
      replace: true,
      state: { captureDescription: 'Beschreibung fürs Formular' },
    });
    expect(hasCapturedPhotos()).toBe(true);
    expect(getCapturedReturnTarget()).toBe('bin-create');
    const taken = takeCapturedPhotos();
    expect(taken.groups).toBeNull();
    expect(taken.files.map((file) => file.name)).toEqual(['capture-1.jpg', 'capture-2.jpg']);
  });

  it('navigates to the created bin after save completes', () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    act(() => {
      mocks.onComplete?.({ id: 'bin-42', name: 'Kiste', icon: '', color: '' });
    });

    expect(mocks.navigate).toHaveBeenCalledWith('/bin/bin-42', { replace: true });
  });

  it('clears the session and stays on the camera after Speichern und nächste Kiste', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Erste Kiste' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Speichern und nächste Kiste' }));
    expect(mocks.submit).toHaveBeenCalledTimes(1);

    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    rerender(<QuickCapture />);

    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.hook.clearPhotos).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '1 Foto fertig' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();

    setPhotos([makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(1);
    expect(
      (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
        .value,
    ).toBe('');
  });

  it('disables saving while create is in flight', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    mocks.loading = true;
    rerender(<QuickCapture />);

    expect(screen.getByRole('button', { name: 'Wird gespeichert…' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Speichern und nächste Kiste' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zurück zur Kamera' })).toBeDisabled();
    expect(mocks.onComplete).not.toBeNull();
  });
});


function makeArea(id: string, name: string): Area {
  return {
    id,
    location_id: 'loc-1',
    name,
    parent_id: null,
    bin_count: 0,
    descendant_bin_count: 0,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

async function chooseArea(currentLabel: string, optionName: string) {
  fireEvent.click(screen.getByRole('button', { name: currentLabel }));
  const option = await screen.findByRole('button', { name: optionName });
  fireEvent.mouseDown(option);
}

describe('QuickCapture area selection', () => {
  beforeEach(() => {
    mocks.areas = [makeArea('a1', 'Garage'), makeArea('a2', 'Keller')];
  });

  it('shows the terminology-aware area question directly before the description', () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    const areaLabel = screen.getByText('Wo steht die Kiste?');
    const descriptionLabel = screen.getByText('Inhalt beschreiben (optional)');
    expect(
      areaLabel.compareDocumentPosition(descriptionLabel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
  });

  it('saves the selected area, remembers it after success, and preselects it on reopen', async () => {
    setPhotos([makePhoto('p1')]);
    const first = render(<QuickCapture />);
    openFinish(1);
    await chooseArea('Kein Bereich', 'Garage');
    expect(screen.getByRole('button', { name: 'Garage' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit).toHaveBeenCalledTimes(1);
    expect(mocks.submit.mock.calls[0][0].areaId).toBe('a1');

    const key = quickCaptureAreaStorageKey('u1', 'loc-1')!;
    // Only a successful save stores the selection.
    expect(localStorage.getItem(key)).toBeNull();

    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    expect(localStorage.getItem(key)).toBe(JSON.stringify('a1'));
    first.unmount();

    setPhotos([makePhoto('p2')]);
    render(<QuickCapture />);
    openFinish(1);
    expect(await screen.findByRole('button', { name: 'Garage' })).toBeTruthy();
  });

  it('remembers an explicitly cleared area and does not restore the old one', async () => {
    rememberQuickCaptureArea('u1', 'loc-1', 'a1');
    setPhotos([makePhoto('p1')]);
    const first = render(<QuickCapture />);
    openFinish(1);
    expect(screen.getByRole('button', { name: 'Garage' })).toBeTruthy();

    await chooseArea('Garage', 'Kein Bereich');
    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit.mock.calls[0][0].areaId).toBeNull();

    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    expect(localStorage.getItem(quickCaptureAreaStorageKey('u1', 'loc-1')!)).toBe('null');
    first.unmount();

    setPhotos([makePhoto('p2')]);
    render(<QuickCapture />);
    openFinish(1);
    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Garage' })).toBeNull();
  });

  it('never preselects or submits a remembered deleted or foreign area id', async () => {
    rememberQuickCaptureArea('u1', 'loc-1', 'deleted-area');
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'deleted-area' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit.mock.calls[0][0].areaId).toBeNull();
  });

  it('ignores a stored area belonging to another user or location', () => {
    rememberQuickCaptureArea('u2', 'loc-1', 'a1');
    rememberQuickCaptureArea('u1', 'loc-2', 'a1');
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
  });

  it('keeps the chosen area across Weiteres Foto and hands it to Weitere Optionen', async () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    await chooseArea('Kein Bereich', 'Keller');
    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Kabel' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Weiteres Foto' }));
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(2);
    expect(screen.getByRole('button', { name: 'Keller' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Weitere Optionen' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/new-bin', {
      replace: true,
      state: { captureDescription: 'Kabel', captureAreaId: 'a2' },
    });
  });

  it('preselects the last successful area on Speichern und nächste Kiste', async () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    await chooseArea('Kein Bereich', 'Garage');
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und nächste Kiste' }));
    expect(mocks.submit.mock.calls[0][0].areaId).toBe('a1');

    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    rerender(<QuickCapture />);
    setPhotos([makePhoto('p2')]);
    rerender(<QuickCapture />);
    openFinish(1);
    expect(screen.getByRole('button', { name: 'Garage' })).toBeTruthy();
  });

  it('includes the area with the background AI quick save payload', async () => {
    mocks.aiEnabled = true;
    mocks.aiSettings = { provider: 'openai' };
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    await chooseArea('Kein Bereich', 'Garage');
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    const payload = mocks.submit.mock.calls[0][0];
    expect(payload.areaId).toBe('a1');
    expect(payload.background).toMatchObject({ rename: true });
  });

  it.each(['areasFailed', 'aiFailed'] as const)('blocks silent fallback after %s and allows retry', (failure) => {
    mocks.aiEnabled = true;
    mocks[failure] = true;
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mocks.retry).toHaveBeenCalled();
    mocks[failure] = false;
    rerender(<QuickCapture />);
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled();
  });

  it('hides area creation for a member while keeping the picker available', async () => {
    mocks.admin = false;
    mocks.areas = [makeArea('a1', 'Garage')];
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Kein Bereich' }));
    expect(await screen.findByText('Garage')).toBeInTheDocument();
    expect(screen.queryByText(/Bereich erstellen/)).toBeNull();
  });

  it('waits for a slow area load without losing the remembered selection', () => {
    rememberQuickCaptureArea('u1', 'loc-1', 'a1');
    mocks.areas = [];
    mocks.areasLoading = true;
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);

    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled();
    const moreOptions = screen.getByRole('button', { name: 'Weitere Optionen' });
    expect(moreOptions).toBeDisabled();
    fireEvent.click(moreOptions);
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(hasCapturedPhotos()).toBe(false);

    mocks.areas = [makeArea('a1', 'Garage')];
    mocks.areasLoading = false;
    rerender(<QuickCapture />);

    expect(screen.getByRole('button', { name: 'Garage' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Weitere Optionen' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit.mock.calls[0][0].areaId).toBe('a1');
  });

  it('never submits a remembered id when the loaded area list is empty', () => {
    rememberQuickCaptureArea('u1', 'loc-1', 'a1');
    mocks.areas = [];
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);

    expect(screen.getByRole('button', { name: 'Kein Bereich' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(mocks.submit.mock.calls[0][0].areaId).toBeNull();
  });

  it('offers direct area creation from the completion view picker', async () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Kein Bereich' }));
    const createOption = await screen.findByRole('button', { name: 'Bereich erstellen…' });
    fireEvent.mouseDown(createOption);
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Bereich erstellen' })).toBeTruthy());
  });
});

function pressBack() {
  act(() => {
    window.history.back();
  });
}

function mockWindowViewport(innerHeight: number, visualViewportHeight: number) {
  const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: innerHeight });
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: {
      height: visualViewportHeight,
      width: 390,
      offsetTop: 0,
      offsetLeft: 0,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
  return () => {
    if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight);
    else Reflect.deleteProperty(window, 'innerHeight');
    if (originalVisualViewport) {
      Object.defineProperty(window, 'visualViewport', originalVisualViewport);
    } else {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  };
}

describe('QuickCapture Android/browser back layers', () => {
  beforeEach(() => {
    mocks.areas = [makeArea('a1', 'Garage')];
  });

  it('closes area creation, picker, finish, and dirty live one layer per back press', async () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    fireEvent.change(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }), {
      target: { value: 'Kabel unterm Regal' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Kein Bereich' }));
    const createOption = await screen.findByRole('button', { name: 'Bereich erstellen…' });
    fireEvent.mouseDown(createOption);
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Bereich erstellen' })).toBeTruthy(),
    );

    // Create area -> back returns to the open area selection.
    pressBack();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Bereich erstellen' })).toBeNull(),
    );
    expect(await screen.findByRole('button', { name: 'Bereich erstellen…' })).toBeTruthy();

    // Area selection -> back closes only the picker.
    pressBack();
    expect(screen.queryByRole('button', { name: 'Bereich erstellen…' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' })).toBeTruthy();

    // Finish -> back returns to live with data preserved.
    pressBack();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();

    // Dirty live -> confirm; cancel preserves data and re-arms back.
    vi.mocked(window.confirm).mockReturnValue(false);
    pressBack();
    expect(window.confirm).toHaveBeenCalledWith('1 Foto verwerfen?');
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    expect(mocks.navigate).not.toHaveBeenCalled();

    openFinish(1);
    expect(
      (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
        .value,
    ).toBe('Kabel unterm Regal');

    // Finish -> live, then confirm discard leaves.
    pressBack();
    vi.mocked(window.confirm).mockReturnValue(true);
    pressBack();
    expect(mocks.navigate).toHaveBeenCalledWith(-1);
  });

  it('returns from the photo viewer to the view that opened it', () => {
    setPhotos([makePhoto('p1'), makePhoto('p2')]);
    render(<QuickCapture />);

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 ansehen' }));
    expect(screen.getByRole('dialog', { name: 'Foto 1 von 2' })).toBeTruthy();
    pressBack();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: '2 Fotos fertig' })).toBeTruthy();

    openFinish(2);
    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 ansehen' }));
    expect(screen.getByRole('dialog', { name: 'Foto 2 von 2' })).toBeTruthy();
    pressBack();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' })).toBeTruthy();
  });

  it('dismisses a focused text input before closing the layer on back', () => {
    setPhotos([makePhoto('p1')]);
    render(<QuickCapture />);
    openFinish(1);
    const textarea = screen.getByRole('textbox', {
      name: 'Inhalt beschreiben (optional)',
    }) as HTMLTextAreaElement;
    textarea.focus();
    fireEvent.change(textarea, { target: { value: 'Nicht verlieren' } });
    expect(document.activeElement).toBe(textarea);

    pressBack();
    expect(document.activeElement).not.toBe(textarea);
    expect(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' })).toBeTruthy();
    expect(textarea.value).toBe('Nicht verlieren');

    pressBack();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
  });

  it('consumes back for blur only when the soft keyboard is visibly open', () => {
    const restoreViewport = mockWindowViewport(800, 500);
    try {
      setPhotos([makePhoto('p1')]);
      render(<QuickCapture />);
      openFinish(1);
      const textarea = screen.getByRole('textbox', {
        name: 'Inhalt beschreiben (optional)',
      }) as HTMLTextAreaElement;
      textarea.focus();
      fireEvent.change(textarea, { target: { value: 'Mit offener Tastatur' } });

      pressBack();
      expect(document.activeElement).not.toBe(textarea);
      expect(screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' })).toBeTruthy();
      expect(textarea.value).toBe('Mit offener Tastatur');

      // Once the keyboard is closed, focus alone no longer blocks finish -> live.
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: { ...window.visualViewport, height: 800 },
      });
      pressBack();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();
    } finally {
      restoreViewport();
    }
  });

  it('does not let focus alone block back when the keyboard is already closed', () => {
    const restoreViewport = mockWindowViewport(800, 800);
    try {
      setPhotos([makePhoto('p1')]);
      render(<QuickCapture />);
      openFinish(1);
      const textarea = screen.getByRole('textbox', {
        name: 'Inhalt beschreiben (optional)',
      }) as HTMLTextAreaElement;
      textarea.focus();
      fireEvent.change(textarea, { target: { value: 'Mit geschlossener Tastatur' } });
      expect(document.activeElement).toBe(textarea);

      pressBack();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByRole('button', { name: '1 Foto fertig' })).toBeTruthy();

      openFinish(1);
      expect(
        (screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' }) as HTMLTextAreaElement)
          .value,
      ).toBe('Mit geschlossener Tastatur');
    } finally {
      restoreViewport();
    }
  });

  it('removes the back guard after Save & Next and re-arms it for the next capture', () => {
    setPhotos([makePhoto('p1')]);
    const { rerender } = render(<QuickCapture />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und nächste Kiste' }));
    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    rerender(<QuickCapture />);

    expect(window.history.state?.__openbinQuickCaptureGuard).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();

    setPhotos([makePhoto('p2')]);
    rerender(<QuickCapture />);
    expect(window.history.state?.__openbinQuickCaptureGuard).toBeDefined();
  });

  it('cleans the history guard before leaving through X and Weitere Optionen', () => {
    setPhotos([makePhoto('p1')]);
    const { unmount } = render(<QuickCapture />);
    openFinish(1);
    expect(window.history.state?.__openbinQuickCaptureGuard).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Weitere Optionen' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/new-bin', {
      replace: true,
      state: { captureDescription: '' },
    });
    expect(window.history.state?.__openbinQuickCaptureGuard).toBeUndefined();
    unmount();

    mocks.navigate.mockClear();
    render(<QuickCapture />);
    expect(window.history.state?.__openbinQuickCaptureGuard).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(mocks.navigate).toHaveBeenCalledWith(-1);
    expect(window.history.state?.__openbinQuickCaptureGuard).toBeUndefined();
  });
});
