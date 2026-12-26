import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setCapturedPhotos, setCapturedReturnTarget } from '@/features/capture/capturedPhotos';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

const { addBinMock } = vi.hoisted(() => ({
  addBinMock: vi.fn(async () => ({ id: 'new-bin-id', name: 'Garage box' })),
}));

vi.mock('@/features/bins/useBins', () => ({
  addBin: addBinMock,
  notifyBinsChanged: vi.fn(),
  useAllTags: () => [],
}));

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }));
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'u1', displayName: 'U', email: 'u@x', avatarUrl: null, createdAt: '', updatedAt: '' },
    activeLocationId: 'loc-1',
  }),
}));
vi.mock('@/features/locations/useLocations', () => ({
  useActiveLocation: () => ({ id: 'loc-1', name: 'Home', term_bin: 'Kiste|Kisten', term_area: 'Bereich|Bereiche', term_location: 'Standort|Standorte' }),
  useLocationList: () => ({ locations: [{ id: 'loc-1', name: 'Home', term_bin: 'Kiste|Kisten', term_area: 'Bereich|Bereiche', term_location: 'Standort|Standorte' }], isLoading: false }),
}));
const { addPhotoMock, showToast } = vi.hoisted(() => ({
  addPhotoMock: vi.fn().mockResolvedValue('photo-id'),
  showToast: vi.fn(),
}));
vi.mock('@/features/photos/usePhotos', () => ({ addPhoto: addPhotoMock }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast }) }));

vi.mock('@/features/areas/AreaPicker', () => ({ AreaPicker: () => null }));
vi.mock('@/features/areas/useAreas', () => ({ useAreaList: () => ({ areas: [], isLoading: false }) }));
vi.mock('../useCustomFields', () => ({
  useCustomFields: () => ({ fields: [], isLoading: false }),
}));
vi.mock('@/features/ai/useAiSettings', () => ({ useAiSettings: () => ({ settings: null, isLoading: false }) }));
vi.mock('@/features/ai/useAiProviderSetup', () => ({ useAiProviderSetup: () => ({ configured: false, setup: null }) }));
vi.mock('@/lib/aiToggle', () => ({ useAiEnabled: () => false }));
vi.mock('@/lib/usePlan', () => ({
  usePlan: () => ({
    planInfo: {
      plan: 'pro', status: 'active', activeUntil: null, previousSubStatus: null,
      selfHosted: true, locked: false, features: {},
      upgradeUrl: null, upgradePlusUrl: null, upgradeProUrl: null, portalUrl: null, subscribePlanUrl: null,
      upgradeAction: null, upgradePlusAction: null, upgradeProAction: null, subscribePlanAction: null, portalAction: null,
      canDowngradeToFree: false, aiCredits: null, cancelAtPeriodEnd: null, billingPeriod: null, trialPeriodDays: 7,
    },
    isLoading: false,
    isPro: false, isPlus: false, isFree: false, isSelfHosted: true, isLocked: false,
    isGated: () => false,
    refresh: vi.fn(), usage: null, overLimits: null, isOverAnyLimit: false,
    isLocationOverLimit: () => false, refreshUsage: vi.fn(),
  }),
}));
vi.mock('../useAiFillState', () => ({
  useAiFillState: () => ({
    filled: new Set(),
    snapshot: vi.fn(),
    markFilled: vi.fn(),
    undo: vi.fn(() => null),
    reset: vi.fn(),
    keyFor: (field: string) => field,
    styleFor: () => undefined,
  }),
}));
vi.mock('../useItemEntry', () => ({
  useItemEntry: () => ({
    quickAdd: {
      value: '',
      setValue: vi.fn(),
      saving: false,
      state: 'idle',
      expandedText: '',
      setExpandedText: vi.fn(),
      checked: new Map(),
      structuredItems: null,
      isStructuring: false,
      structureError: null,
      selectedCount: 0,
      handleAdd: vi.fn(),
      handlePaste: vi.fn(),
      handleAiClick: vi.fn(),
      handleExpandedKeyDown: vi.fn(),
      handleExtractClick: vi.fn(),
      toggleChecked: vi.fn(),
      handleConfirmAdd: vi.fn(),
      backToExpanded: vi.fn(),
      cancelExpanded: vi.fn(),
    },
    dictation: undefined,
    canTranscribe: false,
  }),
}));

import { NewBinPage } from '../NewBinPage';

afterEach(() => {
  navigateMock.mockReset();
  addBinMock.mockClear();
  addPhotoMock.mockClear();
  showToast.mockClear();
});

describe('NewBinPage submit', () => {
  it.each([1, 2, 5])('uploads %i camera photos to the same new bin', async (count) => {
    const files = Array.from({ length: count }, (_, i) =>
      new File(['image'], `photo-${i}.jpg`, { type: 'image/jpeg' }));
    setCapturedPhotos(files, files.map(() => 0));
    setCapturedReturnTarget('bin-create');
    render(<MemoryRouter><NewBinPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Garage box' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/bin/new-bin-id'));
    expect(addBinMock).toHaveBeenCalledTimes(1);
    expect(addPhotoMock).toHaveBeenCalledTimes(count);
    for (const file of files) expect(addPhotoMock).toHaveBeenCalledWith('new-bin-id', file);
    expect(showToast).not.toHaveBeenCalled();
  });

  it('retries only missing photos without creating another bin', async () => {
    addPhotoMock.mockRejectedValueOnce(new Error('Upload failed'));
    setCapturedPhotos([new File(['a'], 'a.jpg'), new File(['b'], 'b.jpg')], [0, 0]);
    setCapturedReturnTarget('bin-create');
    render(<MemoryRouter><NewBinPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Garage box' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('1 Foto konnte nicht hochgeladen werden');
    expect(navigateMock).not.toHaveBeenCalled();
    expect(addPhotoMock).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Upload wiederholen' }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/bin/new-bin-id'));
    expect(addBinMock).toHaveBeenCalledTimes(1);
    expect(addPhotoMock).toHaveBeenCalledTimes(3);
    expect(addPhotoMock).toHaveBeenLastCalledWith('new-bin-id', expect.objectContaining({ name: 'a.jpg' }));
  });

  it('navigates to /bin/:id after a single-bin submit', async () => {
    render(
      <MemoryRouter initialEntries={['/new-bin']}>
        <Routes><Route path="/new-bin" element={<NewBinPage />} /></Routes>
      </MemoryRouter>,
    );

    const nameInput = screen.getByLabelText(/name/i) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Garage box' } });
    const submit = screen.getByRole('button', { name: /^Erstellen$/i });
    fireEvent.click(submit);

    await waitFor(() => expect(addBinMock).toHaveBeenCalledTimes(1));
    expect(addBinMock).toHaveBeenCalledWith(
      expect.objectContaining({ locationId: 'loc-1', name: 'Garage box' }),
    );
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/bin/new-bin-id'));
  });
});
