import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeCommandDraft, setCommandDraft } from '@/features/ai/commandDraft';
import { getCommandInputRef } from '@/features/tour/TourProvider';
import { BinListPage } from '../BinListPage';

const mocks = vi.hoisted(() => ({
  aiEnabled: true,
  aiGated: false,
  activeLocationId: 'loc-1' as string | null,
  open: vi.fn(),
  usePaginatedBinList: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    activeLocationId: mocks.activeLocationId,
    setActiveLocationId: vi.fn(),
    token: 'tok',
    user: { id: 'u1' },
    demoMode: false,
  }),
}));

vi.mock('@/lib/usePermissions', () => ({
  usePermissions: () => ({ isAdmin: false, canWrite: true, canCreateBin: true }),
}));

vi.mock('@/lib/aiToggle', () => ({
  useAiEnabled: () => ({
    aiEnabled: mocks.aiEnabled,
    aiGated: mocks.aiGated,
    setAiEnabled: vi.fn(),
    isLoading: false,
  }),
}));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/features/qrcode/ScanDialogContext', () => ({
  useScanDialog: () => ({ openScanDialog: vi.fn() }),
}));

vi.mock('@/features/areas/useAreas', () => ({
  useAreaList: () => ({ areas: [] }),
}));

vi.mock('@/features/tags/useTagStyle', () => ({
  useTagStyle: () => () => undefined,
}));

vi.mock('@/features/tour/TourLauncher', () => ({
  TourLauncher: () => null,
}));

vi.mock('@/features/locations/useLocations', () => ({
  useLocationList: () => ({ locations: [], isLoading: false }),
}));

vi.mock('@/features/layout/LocationSwitcher', () => ({
  LocationSwitcher: () => null,
}));

vi.mock('@/lib/bulk/useBulkSelection', () => ({
  useBulkSelection: () => ({
    selectedIds: new Set<string>(),
    selectable: false,
    toggleSelect: vi.fn(),
    clearSelection: vi.fn(),
  }),
}));

vi.mock('@/lib/bulk/BulkActionBar', () => ({
  BulkActionBar: () => null,
}));

vi.mock('../useBins', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../useBins')>();
  return {
    ...actual,
    usePaginatedBinList: (...args: unknown[]) => {
      mocks.usePaginatedBinList(...args);
      return { bins: [], totalCount: 0, totalPages: 1, isLoading: false, error: null };
    },
    useAllTags: () => [],
    updateBin: vi.fn(),
  };
});

vi.mock('../useBinCreateFromCapture', () => ({
  useBinCreateFromCapture: () => ({
    createOpen: false,
    setCreateOpen: vi.fn(),
    createInitialPhotos: null,
    createInitialGroups: null,
    onCreateInitialPhotosConsumed: vi.fn(),
  }),
}));

vi.mock('../usePageSize', () => ({
  usePageSize: () => ({ pageSize: 24, setPageSize: vi.fn(), pageSizeOptions: [24] }),
}));

vi.mock('../useViewMode', () => ({
  useViewMode: () => ({ viewMode: 'grid', setViewMode: vi.fn() }),
}));

vi.mock('../useCustomFields', () => ({
  useCustomFields: () => ({ fields: [] }),
}));

vi.mock('../useColumnVisibility', () => ({
  useColumnVisibility: () => ({
    visibility: {},
    toggleField: vi.fn(),
    applicableFields: [],
    isVisible: () => true,
  }),
}));

vi.mock('../useBulkDialogs', () => ({
  useBulkDialogs: () => ({ isOpen: () => false, open: vi.fn(), close: vi.fn() }),
}));

vi.mock('../useBulkActions', () => ({
  useBulkActions: () => ({
    bulkDelete: vi.fn(),
    bulkPinToggle: vi.fn(),
    bulkDuplicate: vi.fn(),
    pinLabel: '',
    isBusy: false,
  }),
}));

vi.mock('../galleryReturn', () => ({
  useGalleryReturn: (_key: string, bins: unknown[], totalCount: number) => ({
    bins,
    totalCount,
    returning: false,
  }),
}));

vi.mock('../BackgroundAnalysisStatus', () => ({
  BackgroundAnalysisStatus: () => null,
}));

vi.mock('../BinListDialogs', () => ({ BinListDialogs: () => null }));
vi.mock('../BinListSkeleton', () => ({ BinListSkeleton: () => null }));
vi.mock('../BinCard', () => ({ BinCard: () => null }));
vi.mock('../BinCompactCard', () => ({ BinCompactCard: () => null }));
vi.mock('../BinGalleryCard', () => ({ BinGalleryCard: () => null }));
vi.mock('../BinTableView', () => ({ BinTableView: () => null }));
vi.mock('../DeleteBinDialog', () => ({ DeleteBinDialog: () => null }));
vi.mock('../SearchBarOverflowMenu', () => ({ SearchBarOverflowMenu: () => null }));
vi.mock('../buildBinBulkActions', () => ({ buildBinBulkActions: () => [] }));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}{location.search}</div>;
}

function SearchNavButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/bins?focus=search')}>
      nav-search
    </button>
  );
}

function renderBins(entry: string, extra?: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/bins" element={<><BinListPage /><LocationProbe />{extra}</>} />
      </Routes>
    </MemoryRouter>,
  );
}

function currentSearchParams() {
  const text = screen.getByTestId('location').textContent ?? '';
  const query = text.slice(text.indexOf('?') + 1);
  return new URLSearchParams(text.includes('?') ? query : '');
}

beforeEach(() => {
  localStorage.clear();
  mocks.aiEnabled = true;
  mocks.aiGated = false;
  mocks.activeLocationId = 'loc-1';
  mocks.open.mockClear();
  mocks.usePaginatedBinList.mockClear();
  getCommandInputRef().current = { open: mocks.open, close: vi.fn() };
  setCommandDraft(null);
});

afterEach(() => {
  getCommandInputRef().current = null;
  setCommandDraft(null);
});

describe('BinListPage unified search', () => {
  it('focuses search from ?focus=search, strips the flag, and keeps filters/query', () => {
    renderBins('/bins?focus=search&q=hammer&tags=tools&has_items=true');

    const input = screen.getByRole('textbox', { name: 'Kisten durchsuchen' });
    expect(input).toHaveFocus();
    expect((input as HTMLInputElement).value).toBe('hammer');
    expect(screen.getByText('tools')).toBeDefined();

    const params = currentSearchParams();
    expect(params.get('focus')).toBeNull();
    expect(params.get('q')).toBe('hammer');
    expect(params.get('tags')).toBe('tools');
    expect(params.get('has_items')).toBe('true');
  });

  it('focuses search on same-page navigation and restores active filters in the URL', () => {
    renderBins('/bins?q=hammer&tags=tools', <SearchNavButton />);
    const input = screen.getByRole('textbox', { name: 'Kisten durchsuchen' });
    expect(input).not.toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'nav-search' }));

    expect(input).toHaveFocus();
    const params = currentSearchParams();
    expect(params.get('focus')).toBeNull();
    expect(params.get('q')).toBe('hammer');
    expect(params.get('tags')).toBe('tools');
  });

  it('removes the focus flag with replace so Back keeps the earlier history entry', async () => {
    const router = createMemoryRouter(
      [
        { path: '/settings', element: <div>settings</div> },
        { path: '/bins', element: <><BinListPage /><LocationProbe /></> },
      ],
      {
        initialEntries: ['/settings', '/bins?focus=search&q=hammer&tags=tools'],
        initialIndex: 1,
      },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('textbox', { name: 'Kisten durchsuchen' })).toHaveFocus();

    await act(async () => {
      await router.navigate(-1);
    });

    expect(router.state.location.pathname).toBe('/settings');
  });

  it('keeps live results while typing in the focused search', async () => {
    renderBins('/bins?focus=search');
    const input = screen.getByRole('textbox', { name: 'Kisten durchsuchen' });
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: 'bohrer' } });

    await waitFor(() => {
      expect(mocks.usePaginatedBinList).toHaveBeenLastCalledWith(
        'bohrer',
        expect.any(String),
        expect.any(String),
        expect.any(Object),
        expect.any(Number),
        expect.any(Number),
        expect.any(Function),
      );
      expect(currentSearchParams().get('q')).toBe('bohrer');
    }, { timeout: 1000 });
  });

  it('offers one compact mobile AI action that prefills the current search without sending', () => {
    renderBins('/bins?q=akkuschrauber');

    const searchAi = screen
      .getAllByRole('button', { name: 'KI fragen' })
      .find((button) => button.className.includes('lg:hidden'));
    expect(searchAi).toBeDefined();
    fireEvent.click(searchAi!);

    expect(mocks.open).toHaveBeenCalledOnce();
    expect(consumeCommandDraft()).toBe('akkuschrauber');
  });

  it('hides the search AI action when AI is disabled', () => {
    mocks.aiEnabled = false;
    renderBins('/bins?q=hammer');
    expect(screen.queryByRole('button', { name: 'KI fragen' })).toBeNull();
  });

  it('keeps gated AI behind upgrade instead of opening the chat', () => {
    mocks.aiEnabled = false;
    mocks.aiGated = true;
    renderBins('/bins?q=hammer');

    const searchAi = screen
      .getAllByRole('button', { name: 'KI fragen' })
      .find((button) => button.className.includes('lg:hidden'));
    expect(searchAi).toBeDefined();
    fireEvent.click(searchAi!);

    expect(mocks.open).not.toHaveBeenCalled();
    expect(consumeCommandDraft()).toBeNull();
  });
});
