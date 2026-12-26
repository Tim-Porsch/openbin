import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({
  apiFetch: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock('@/lib/auth', () => ({
  useAuth: vi.fn(() => ({ activeLocationId: 'loc-1' })),
}));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: vi.fn(() => ({ showToast: vi.fn() })),
}));

vi.mock('../useCheckouts', () => ({
  returnItem: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/features/qrcode/QrScanner', () => ({
  QrScanner: ({ onScanSuccess }: { onScanSuccess: (text: string) => void; paused: boolean }) => (
    <div data-testid="qr-scanner">
      <button type="button" onClick={() => onScanSuccess('openbin://bin/bin-origin')}>
        Scan original
      </button>
      <button type="button" onClick={() => onScanSuccess('openbin://bin/bin-alt')}>
        Scan alternate
      </button>
      <button type="button" onClick={() => onScanSuccess('openbin://bin/bin-wrong')}>
        Scan wrong location
      </button>
      <button type="button" onClick={() => onScanSuccess('https://example.com/not-a-bin')}>
        Scan invalid
      </button>
    </div>
  ),
}));

vi.mock('@/lib/qr', () => ({
  BIN_URL_REGEX: /(?:openbin:\/\/bin\/|https?:\/\/[^/]+(?:\/[^/]+)*\/bin\/)([\w-]{4,36})(?:[/?#]|$)/i,
}));

vi.mock('@/features/bins/useBins', () => ({
  useBinList: vi.fn(() => ({
    bins: [
      { id: 'bin-origin', name: 'Tool Box', area_name: '', icon: '', color: '' },
      { id: 'bin-alt', name: 'Alt Shelf', area_name: '', icon: '', color: '' },
    ],
    isLoading: false,
  })),
  lookupBinByCodeSafe: vi.fn(),
}));

vi.mock('@/features/dashboard/scanHistory', () => ({
  recordScan: vi.fn(),
}));

vi.mock('@/features/usage/recordBinUsage', () => ({
  recordBinUsage: vi.fn(),
}));

import { apiFetch } from '@/lib/api';
import { ReturnItemDialog } from '../ReturnItemDialog';
import { returnItem } from '../useCheckouts';

const mockApiFetch = vi.mocked(apiFetch);
const mockReturnItem = vi.mocked(returnItem);

function renderDialog() {
  const onOpenChange = vi.fn();
  const result = render(
    <MemoryRouter>
      <ReturnItemDialog
        open
        onOpenChange={onOpenChange}
        itemName="Hammer"
        binId="bin-origin"
        itemId="item-1"
        originBinName="Tool Box"
      />
    </MemoryRouter>,
  );
  return { ...result, onOpenChange };
}

async function openDestinationScanner() {
  await screen.findByText('Ursprüngliche Kiste');
  fireEvent.click(screen.getByText('Andere Kiste'));
  fireEvent.click(screen.getByText('QR-Code der Ziel-Kiste scannen'));
  await screen.findByTestId('qr-scanner');
}

beforeEach(() => {
  vi.clearAllMocks();
  mockReturnItem.mockResolvedValue(undefined as never);
});

describe('ReturnItemDialog QR destination scan', () => {
  it('ignores a late scan result after choosing a destination manually', async () => {
    let finish!: (value: unknown) => void;
    mockApiFetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    renderDialog();
    await openDestinationScanner();
    fireEvent.click(screen.getByText('Scan original'));
    fireEvent.click(screen.getByText('Alt Shelf'));
    await act(async () => finish({ id: 'bin-origin', location_id: 'loc-1', name: 'Tool Box' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zurückgeben' }));
    expect(mockReturnItem).toHaveBeenCalledWith('bin-origin', 'item-1', 'bin-alt');
  });

  it('selects a scanned alternate bin inline, keeps one dialog, and waits for explicit Return', async () => {
    mockApiFetch.mockResolvedValue({
      id: 'bin-alt',
      name: 'Alt Shelf',
      location_id: 'loc-1',
    } as never);
    renderDialog();
    await openDestinationScanner();

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(screen.getByText('Scan alternate'));

    await waitFor(() => {
      expect(screen.getByText(/Gescanntes Ziel:/)).toHaveTextContent('Alt Shelf');
    });
    expect(mockReturnItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Zurückgeben' }));
    await waitFor(() => {
      expect(mockReturnItem).toHaveBeenCalledWith('bin-origin', 'item-1', 'bin-alt');
    });
  });

  it('accepts the original bin from a scan and returns without a target bin', async () => {
    mockApiFetch.mockResolvedValue({
      id: 'bin-origin',
      name: 'Tool Box',
      location_id: 'loc-1',
    } as never);
    renderDialog();
    await openDestinationScanner();

    fireEvent.click(screen.getByText('Scan original'));

    await waitFor(() => {
      expect(screen.queryByText('QR-Code der Ziel-Kiste scannen')).toBeNull();
    });
    expect(mockReturnItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Zurückgeben' }));
    await waitFor(() => {
      expect(mockReturnItem).toHaveBeenCalledWith('bin-origin', 'item-1', undefined);
    });
  });

  it('shows an error for a bin outside the active location and does not auto-submit', async () => {
    mockApiFetch.mockResolvedValue({
      id: 'bin-wrong',
      name: 'Other Place',
      location_id: 'loc-2',
    } as never);
    renderDialog();
    await openDestinationScanner();

    fireEvent.click(screen.getByText('Scan wrong location'));

    await waitFor(() => {
      expect(screen.getByText('Diese Kiste ist an einem anderen Standort')).toBeTruthy();
    });
    expect(screen.queryByText(/Gescanntes Ziel:/)).toBeNull();
    expect(mockReturnItem).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('shows an invalid QR error and allows retrying', async () => {
    renderDialog();
    await openDestinationScanner();

    fireEvent.click(screen.getByText('Scan invalid'));

    await waitFor(() => {
      expect(screen.getByText('Kein gültiger Kiste-QR-Code')).toBeTruthy();
    });
    expect(mockReturnItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Erneut scannen'));
    await waitFor(() => {
      expect(screen.getByTestId('qr-scanner')).toBeTruthy();
    });
  });

  it('retains a manual bin choice when scanning is stopped or fails', async () => {
    mockApiFetch.mockResolvedValue({
      id: 'bin-wrong',
      name: 'Other Place',
      location_id: 'loc-2',
    } as never);
    renderDialog();
    await screen.findByText('Ursprüngliche Kiste');

    fireEvent.click(screen.getByText('Andere Kiste'));
    await screen.findByText('Alt Shelf');
    fireEvent.click(screen.getByText('Alt Shelf'));
    fireEvent.click(screen.getByText('QR-Code der Ziel-Kiste scannen'));
    await screen.findByTestId('qr-scanner');

    fireEvent.click(screen.getByText('Scan wrong location'));
    await waitFor(() => {
      expect(screen.getByText('Diese Kiste ist an einem anderen Standort')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Scannen stoppen'));
    await waitFor(() => {
      expect(screen.queryByTestId('qr-scanner')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Zurückgeben' }));
    await waitFor(() => {
      expect(mockReturnItem).toHaveBeenCalledWith('bin-origin', 'item-1', 'bin-alt');
    });
  });
});
