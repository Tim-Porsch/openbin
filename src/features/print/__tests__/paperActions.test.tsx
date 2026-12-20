import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { usePrintPageActions } from '../usePrintPageActions';

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ activeLocationId: 'l' }) }));
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn(async () => ({ formatKey: 'avery-5126' })) }));
vi.mock('@/features/areas/useAreas', () => ({ useAreaList: () => ({ areas: [] }) }));
vi.mock('@/features/bins/useBins', () => ({
  useBinList: () => ({ bins: [{ id: 'one' }, { id: 'two' }], isLoading: false }),
}));
it('fills only the available positions and switches back to the stored sticker template', async () => {
  const { result } = renderHook(() => usePrintPageActions(), { wrapper: MemoryRouter });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.labelSheetProps.format).toMatchObject({ key: 'paper', columns: 3, cutLines: true });
  act(() => result.current.selection.toggleBin('one'));
  act(() => result.current.format.setFill(true));
  expect(result.current.expandedBinCount).toBe(12);
  act(() => result.current.format.setOffset(3));
  expect(result.current.expandedBinCount).toBe(9);
  act(() => result.current.format.updatePaper({ columns: 5, rows: 7 }));
  expect(result.current.expandedBinCount).toBe(35);
  act(() => result.current.selection.toggleBin('two'));
  expect(result.current.expandedBinCount).toBe(2);
  act(() => result.current.format.chooseMode('stickers'));
  expect(result.current.labelSheetProps.format).toMatchObject({
    key: 'avery-5126',
    cutLines: false,
    startOffset: 0,
  });
  act(() => result.current.format.chooseMode('paper'));
  expect(result.current.labelSheetProps.format.columns).toBe(5);
});

it('keeps design choices when switching QR profiles', async () => {
  const { result } = renderHook(() => usePrintPageActions(), { wrapper: MemoryRouter });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.labelSheetProps).toMatchObject({ showIcon: false, showColorSwatch: false });
  act(() => result.current.handleUpdateLabelOption('showBinName', false));
  act(() => result.current.setQrProfile('custom'));
  expect(result.current.labelSheetProps).toMatchObject({
    showIcon: true,
    showColorSwatch: true,
    showBinName: false,
  });
});
