import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import type { Bin } from '@/types';
import { InventoryUpdate } from '../InventoryUpdate';

const mocks = vi.hoisted(() => ({ showToast: vi.fn(), stream: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn(async () => ({ undo: 'restore' })) }));
vi.mock('../useBins', () => ({ notifyBinsChanged: vi.fn() }));
vi.mock('@/features/photos/usePhotos', () => ({ notifyPhotosChanged: vi.fn() }));
vi.mock('@/features/ai/useAiStream', () => ({
  useAiStream: () => ({ stream: mocks.stream, clear: vi.fn() }),
}));

it('reviews only fresh photos and waits for explicit removal before saving', async () => {
  const bin = {
    id: 'a',
    name: 'Tools',
    location_id: 'loc',
    items: [{ id: 'p', name: 'Plaster', quantity: null }],
  } as Bin;
  mocks.stream.mockResolvedValue({
    observations: [{ index: 0, name: 'Plaster', quantity: null, status: 'missing' }],
  });
  render(
    <MemoryRouter>
      <InventoryUpdate bin={bin} photoIds={['old']} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Update inventory'));
  const files = [
    new File(['a'], 'one.jpg', { type: 'image/jpeg' }),
    new File(['b'], 'two.jpg', { type: 'image/jpeg' }),
  ];
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files } });
  const keep = await screen.findByRole('button', { name: 'Keep Plaster' });
  expect(keep.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('Partial view')).toBeTruthy();
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['c'], 'three.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByText('Partial view');
  expect(mocks.stream.mock.calls[1][0].getAll('photos')).toHaveLength(3);
  expect(mocks.stream.mock.calls[0][0].getAll('photos')).toHaveLength(2);
  expect(mocks.stream.mock.calls[0][0].has('photoIds')).toBe(false);
  expect(apiFetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Plaster' }));
  expect(screen.getByText(/1 item.*before → 0 after/)).toBeTruthy();
  fireEvent.click(screen.getByText('Save inventory'));
  await waitFor(() => expect(mocks.showToast).toHaveBeenCalled());
  const body = vi.mocked(apiFetch).mock.calls[0][1]?.body as FormData;
  expect(JSON.parse(String(body.get('patch')))).toMatchObject({
    photoIds: ['old'],
    changes: [{ id: 'p', quantity: null }],
  });
  mocks.showToast.mock.calls[0][0].action.onClick();
  expect(apiFetch).toHaveBeenLastCalledWith('/api/bins/a/inventory', {
    method: 'POST',
    body: { undo: 'restore' },
  });
});

it('focuses dictation, reviews only stated changes and preserves the photo set', async () => {
  vi.clearAllMocks();
  const bin = {
    id: 'a',
    name: 'Tools',
    location_id: 'loc',
    items: [
      { id: 'p', name: 'Plaster', quantity: null },
      { id: 'k', name: 'Knife', quantity: 1 },
    ],
  } as Bin;
  mocks.stream.mockResolvedValue({
    observations: [
      { index: 0, name: 'Plaster', status: 'removed', quantity: null, evidence: 'aufgebraucht' },
      { index: 1, name: 'Knife', status: 'uncertain', quantity: null },
      { index: -1, name: 'Tape', status: 'new', quantity: 2 },
    ],
  });
  render(
    <MemoryRouter>
      <InventoryUpdate bin={bin} photoIds={['old']} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Describe changes'));
  const field = await screen.findByRole('textbox');
  expect(document.activeElement).toBe(field);
  const description = 'Spachtelmasse aufgebraucht, zwei Rollen Klebeband dazu.';
  fireEvent.change(field, { target: { value: description } });
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText('Suggested removals (1)');
  expect(screen.queryByText('Knife')).toBeNull();
  expect(mocks.stream.mock.calls[0][0].get('description')).toBe(description);
  expect(apiFetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Save inventory'));
  await waitFor(() => expect(apiFetch).toHaveBeenCalled());
  const form = vi.mocked(apiFetch).mock.calls[0][1]?.body as FormData;
  const patch = JSON.parse(String(form.get('patch')));
  expect(patch.review).toBeUndefined();
  expect(patch.changes).toEqual([{ id: 'p', quantity: null }]);
  expect(patch.add).toEqual([{ name: 'Tape', quantity: 2 }]);
});

it('combines a typed note and a photo, then allows a correction before saving', async () => {
  vi.clearAllMocks();
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  mocks.stream.mockResolvedValue({ coverage: 'partial', observations: [] });
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByText('Describe changes'));
  const description = 'Der Handschuh gehört nicht dazu.';
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: description } });
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['a'], 'one.jpg', { type: 'image/jpeg' })] },
  });
  fireEvent.click(await screen.findByText('Review changes'));
  await screen.findByText('Partial view');
  const body = mocks.stream.mock.calls[0][0];
  expect(body.get('description')).toBe(description);
  expect(body.has('photo')).toBe(true);
  fireEvent.click(screen.getByText('Edit description'));
  expect((await screen.findByRole('textbox') as HTMLTextAreaElement).value).toBe(description);
  expect(screen.queryByText('Save inventory')).toBeNull();
  expect(apiFetch).not.toHaveBeenCalled();
});
