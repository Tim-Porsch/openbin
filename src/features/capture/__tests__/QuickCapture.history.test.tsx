import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Area } from '@/types';
import { takeCapturedPhotos } from '../capturedPhotos';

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
    photos: MockPhoto[];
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
  hook.removePhoto.mockImplementation((id: string) => {
    hook.photos = hook.photos.filter((photo) => photo.id !== id);
  });
  hook.clearPhotos.mockImplementation(() => {
    hook.photos = [];
  });
  return {
    hook,
    submit: vi.fn(),
    loading: false,
    recovery: null as React.ReactNode,
    onComplete: null as ((bin: { id: string; name: string; icon: string; color: string }) => void) | null,
  };
});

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
  useAuth: () => ({ demoMode: false, user: { id: 'u1' } }),
}));

vi.mock('@/features/ai/useAiSettings', () => ({
  useAiSettings: () => ({ settings: null, isLoading: false }),
}));

vi.mock('@/features/areas/useAreas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/areas/useAreas')>();
  return {
    ...actual,
    useAreaList: () => ({
      areas: [] as Area[],
      areaTree: [],
      unassignedCount: 0,
      isLoading: false,
    }),
  };
});

vi.mock('@/lib/aiToggle', () => ({
  useAiEnabled: () => ({ aiEnabled: false }),
}));

vi.mock('@/lib/audioRecorder', () => ({
  isRecordingSupported: () => false,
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

vi.mock('@/lib/usePermissions', () => ({
  usePermissions: () => ({ canCreateBin: true, canWrite: true, isLoading: false }),
}));

vi.mock('@/lib/usePlan', () => ({
  usePlan: () => ({ isSelfHosted: true, isLocked: false, isLoading: false }),
}));

vi.mock('@/features/qrcode/CaptureQrHint', async () => {
  const { useNavigate: useRouterNavigate } = await import('react-router-dom');
  return {
    CaptureQrHint: ({ enabled }: { enabled: boolean }) => {
      const navigate = useRouterNavigate();
      if (!enabled) return null;
      return (
        <button type="button" onClick={() => navigate('/bin/qr-1', { replace: true })}>
          QR öffnen
        </button>
      );
    },
  };
});

import { CapturePage } from '../CapturePage';

function Home() {
  const navigate = useNavigate();
  return (
    <div>
      <h1>Home</h1>
      <button type="button" onClick={() => navigate('/capture?quick=1')}>
        Kamera öffnen
      </button>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/capture" element={<CapturePage />} />
        <Route path="/bin/:id" element={<h1>Kiste</h1>} />
        <Route path="/new-bin" element={<h1>Neue Kiste</h1>} />
      </Routes>
    </BrowserRouter>
  );
}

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

function enterCapture() {
  fireEvent.click(screen.getByRole('button', { name: 'Kamera öffnen' }));
  expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
}

function pressBrowserBack() {
  act(() => {
    window.history.back();
  });
}

beforeEach(() => {
  mocks.submit.mockReset().mockResolvedValue(undefined);
  mocks.loading = false;
  mocks.recovery = null;
  mocks.onComplete = null;
  mocks.hook.pendingCaptures = 0;
  mocks.hook.isStreaming = true;
  mocks.hook.error = null;
  mocks.hook.photos = [];
  mocks.hook.startCamera.mockClear();
  mocks.hook.stopCamera.mockClear();
  mocks.hook.cleanup.mockClear();
  mocks.hook.removePhoto.mockClear();
  mocks.hook.clearPhotos.mockClear();
  localStorage.clear();
  takeCapturedPhotos();
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
  Object.defineProperty(window, 'confirm', {
    configurable: true,
    value: vi.fn(() => true),
  });
  window.history.replaceState(null, '', '/');
});

describe('QuickCapture BrowserRouter history cleanup', () => {
  it('leaves no capture entry behind after saving to the created bin', async () => {
    const { rerender } = render(<App />);
    enterCapture();
    setPhotos([makePhoto('p1')]);
    rerender(<App />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    expect(await screen.findByRole('heading', { name: 'Kiste' })).toBeTruthy();

    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Foto aufnehmen' })).toBeNull();
  });

  it('leaves no capture entry behind after Weitere Optionen', async () => {
    const { rerender } = render(<App />);
    enterCapture();
    setPhotos([makePhoto('p1')]);
    rerender(<App />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Optionen' }));
    expect(await screen.findByRole('heading', { name: 'Neue Kiste' })).toBeTruthy();

    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Foto aufnehmen' })).toBeNull();
  });

  it('leaves no capture entry behind after QR opens a bin', async () => {
    render(<App />);
    enterCapture();
    fireEvent.click(screen.getByRole('button', { name: 'QR öffnen' }));
    expect(await screen.findByRole('heading', { name: 'Kiste' })).toBeTruthy();

    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Foto aufnehmen' })).toBeNull();
  });

  it('removes the guard after Save & Next so browser back leaves an empty live camera', async () => {
    const { rerender } = render(<App />);
    enterCapture();
    setPhotos([makePhoto('p1')]);
    rerender(<App />);
    openFinish(1);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und nächste Kiste' }));
    act(() => {
      mocks.onComplete?.({ id: 'bin-1', name: 'Kiste', icon: '', color: '' });
    });
    rerender(<App />);
    await waitFor(() =>
      expect(window.history.state?.__openbinQuickCaptureGuard).toBeUndefined(),
    );

    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('closes through X and reopens without stale history traps', async () => {
    const first = render(<App />);
    enterCapture();
    setPhotos([makePhoto('p1')]);
    first.rerender(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    first.unmount();

    vi.mocked(window.confirm).mockClear();
    setPhotos([]);
    render(<App />);
    enterCapture();
    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('redirects legacy /capture?batch=1 to the live quick capture', async () => {
    window.history.replaceState(null, '', '/');
    window.history.pushState(null, '', '/capture?batch=1');
    render(<App />);

    await waitFor(() => expect(window.location.search).toBe('?quick=1'));
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mehrere Kisten' })).toBeNull();

    pressBrowserBack();
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeTruthy();
  });
});
