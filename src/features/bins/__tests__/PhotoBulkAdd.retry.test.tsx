import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { BulkAddAction, BulkAddState } from '@/features/bulk-add/useBulkGroupAdd';
import { addPhoto } from '@/features/photos/usePhotos';
import { PhotoBulkAdd } from '../PhotoBulkAdd';
import { addBin } from '../useBins';

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ activeLocationId: 'home' }) }));
vi.mock('@/lib/terminology', () => ({ useTerminology: () => ({ bin: 'bin', bins: 'bins', Bins: 'Bins' }) }));
vi.mock('../useBins', () => ({
  addBin: vi.fn(async ({ name }) => ({ id: name })),
  notifyBinsChanged: vi.fn(),
}));
vi.mock('@/features/photos/usePhotos', () => ({ addPhoto: vi.fn(async () => 'photo') }));
vi.mock('@/features/photos/compressImage', () => ({ compressImage: async (file: File) => file }));
vi.mock('../BinCreateSuccess', () => ({
  BinCreateSuccess: ({ createdBins }: { createdBins: { id: string }[] }) => <p>{createdBins.map((b) => b.id).join(',')}</p>,
}));
vi.mock('@/features/bulk-add/GroupReviewStep', () => ({ GroupReviewStep: () => null }));
vi.mock('@/features/bulk-add/PhotoGroupingGrid', () => ({
  PhotoGroupingGrid: ({ state, dispatch }: { state: BulkAddState; dispatch: React.Dispatch<BulkAddAction> }) => (
    <button type="button" onClick={() => {
      state.groups.forEach((g, i) => {
        dispatch({ type: 'UPDATE_GROUP', id: g.id, changes: { name: `box${i}` } });
      });
      dispatch({ type: 'GO_TO_SUMMARY' });
    }}>Review</button>
  ),
}));

it('waits for uploads and retries only missing files while preserving all successful bins', async () => {
  const files = ['a', 'b', 'c'].map((name) => new File([name], `${name}.jpg`, { type: 'image/jpeg' }));
  vi.mocked(addPhoto).mockRejectedValueOnce(new Error('Offline'));
  render(<PhotoBulkAdd initialPhotos={files} initialGroups={[0, 0, 1]} aiSettings={null}
    aiReady={false} canRecord={false} onComplete={vi.fn()} onExitToForm={vi.fn()} />);
  fireEvent.click(screen.getByText('Review'));
  fireEvent.click(screen.getByRole('button', { name: 'Create 2 Bins' }));
  const retry = await screen.findByRole('button', { name: 'Retry 1 failed' });
  expect(screen.getByText(/1 photo failed to upload/)).toBeInTheDocument();
  expect(screen.queryByText('box0,box1')).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText('box0,box1')).toBeInTheDocument();
  expect(addBin).toHaveBeenCalledTimes(2);
  expect(vi.mocked(addPhoto).mock.calls.map(([id, image]) => [id, image.name])).toEqual([
    ['box0', 'a.jpg'], ['box0', 'b.jpg'], ['box1', 'c.jpg'], ['box0', 'a.jpg'],
  ]);
});
