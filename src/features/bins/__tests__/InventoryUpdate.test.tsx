import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import type { Bin } from '@/types';
import { InventoryUpdate } from '../InventoryUpdate';

const mocks = vi.hoisted(() => ({ showToast: vi.fn(), stream: vi.fn(), cancel: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn(async () => ({ undo: 'restore' })) }));
vi.mock('../useBins', () => ({ notifyBinsChanged: vi.fn() }));
vi.mock('@/features/photos/usePhotos', () => ({ notifyPhotosChanged: vi.fn() }));
vi.mock('@/features/ai/useAiStream', () => ({
  useAiStream: () => ({ stream: mocks.stream, clear: vi.fn(), cancel: mocks.cancel }),
}));

it('keeps full accessible names while showing compact mobile labels', () => {
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  const update = screen.getByRole('button', { name: 'Update inventory' });
  const describe = screen.getByRole('button', { name: 'Describe changes' });
  expect(update).toHaveTextContent('Photo update');
  expect(update).toHaveTextContent('Update inventory');
  expect(describe).toHaveTextContent('Describe');
  expect(describe).toHaveTextContent('Describe changes');
  expect(update.parentElement).toHaveClass('grid', 'grid-cols-2');
});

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
  fireEvent.click(screen.getByRole('button', { name: 'Update inventory' }));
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
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  const field = await screen.findByRole('textbox');
  expect(document.activeElement).toBe(field);
  const description = 'Spachtelmasse aufgebraucht, zwei Rollen Klebeband dazu.';
  fireEvent.change(field, { target: { value: description } });
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText('Suggested removals (1)');
  expect(screen.queryByText('Knife')).toBeNull();
  expect(mocks.stream.mock.calls[0][0].get('description')).toBe(description);
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.click(await screen.findByRole('button', { name: /go back|cancel/i }));
  expect(await screen.findByText('Suggested removals (1)')).toBeInTheDocument();
  expect(screen.getByText(description)).toBeInTheDocument();
  expect(mocks.stream).toHaveBeenCalledTimes(1);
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
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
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

it('removes an individual photo at the cap, invalidates the old review and analyzes the retaken set', async () => {
  vi.clearAllMocks();
  mocks.stream.mockReset();
  mocks.stream.mockResolvedValue({ observations: [] });
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.click(screen.getByText('Add photo'));
  const names = ['one.jpg', 'two.jpg', 'three.jpg', 'four.jpg', 'five.jpg'];
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: names.map((name) => new File([name], name, { type: 'image/jpeg' })) },
  });
  await screen.findByRole('button', { name: 'Review changes' });
  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(5);
  expect(screen.queryByText('Add photo')).toBeNull();
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText('Save inventory');
  fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
  expect(screen.queryByText('Save inventory')).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(4);
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['new'], 'new.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByRole('button', { name: 'Review changes' });
  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(5);
  fireEvent.click(screen.getByText('Review changes'));
  await waitFor(() => expect(mocks.stream).toHaveBeenCalledTimes(2));
  const photos = mocks.stream.mock.calls[1][0].getAll('photos') as File[];
  expect(photos.map((file) => file.name)).toEqual(['one.jpg', 'three.jpg', 'four.jpg', 'five.jpg', 'new.jpg']);
});

it('ignores a stale AI result after a photo is removed while analyzing', async () => {
  vi.clearAllMocks();
  mocks.stream.mockReset();
  let resolveStream!: (value: unknown) => void;
  mocks.stream.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveStream = resolve;
    }),
  );
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: {
      files: [
        new File(['a'], 'one.jpg', { type: 'image/jpeg' }),
        new File(['b'], 'two.jpg', { type: 'image/jpeg' }),
      ],
    },
  });
  await screen.findByRole('button', { name: 'Review changes' });
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText(/Identifying contents/);
  fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
  await act(async () => {
    resolveStream({
      observations: [{ index: -1, name: 'Ghost', status: 'new', quantity: null }],
    });
  });
  expect(mocks.cancel).toHaveBeenCalled();
  expect(screen.queryByText('Ghost')).toBeNull();
  expect(screen.queryByText('Save inventory')).toBeNull();
  expect(screen.getByText('Review changes')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(1);
});

it('confirms before dismissing an unsaved draft from Cancel, backdrop and Escape', () => {
  vi.clearAllMocks();
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('textbox')).toBeTruthy();
  fireEvent.click(document.querySelector('[role="presentation"]')!);
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('textbox')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('textbox')).toBeTruthy();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('textbox')).toBeNull();
  vi.unstubAllGlobals();
});

it('corrects suggested quantities locally and never turns a cleared quantity into a removal', async () => {
  vi.clearAllMocks();
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [{ id: 'p', name: 'Tape', quantity: 1 }] } as Bin;
  mocks.stream.mockResolvedValue({
    observations: [
      { index: 0, name: 'Tape', status: 'stated', quantity: 3 },
      { index: -1, name: 'Nails', status: 'new', quantity: null },
    ],
  });
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'More tape and nails' } });
  fireEvent.click(screen.getByText('Review changes'));
  const tape = await screen.findByLabelText('Quantity for Tape');
  for (const value of ['', '0', '1.5', '1000000']) {
    fireEvent.change(tape, { target: { value } });
    expect(screen.getByText('Save inventory')).toBeDisabled();
  }
  fireEvent.change(tape, { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('Quantity for Nails'), { target: { value: '12' } });
  fireEvent.click(screen.getByText('Save inventory'));
  await waitFor(() => expect(mocks.showToast).toHaveBeenCalled());
  expect(mocks.stream).toHaveBeenCalledTimes(1);
  const form = vi.mocked(apiFetch).mock.calls[0][1]?.body as FormData;
  expect(JSON.parse(String(form.get('patch')))).toMatchObject({
    changes: [{ id: 'p', quantity: 5 }],
    add: [{ name: 'Nails', quantity: 12 }],
  });
});

it('retains a rejected removal when reviewing unchanged text again', async () => {
  vi.clearAllMocks();
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [{ id: 'p', name: 'Tape', quantity: 1 }] } as Bin;
  mocks.stream.mockResolvedValue({
    observations: [{ index: 0, name: 'Tape', status: 'removed', quantity: null }],
  });
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Used tape' } });
  fireEvent.click(screen.getByText('Review changes'));
  fireEvent.click(await screen.findByRole('button', { name: 'Keep Tape' }));
  fireEvent.click(screen.getByText('Edit description'));
  fireEvent.click(screen.getByText('Review changes'));
  expect(await screen.findByRole('button', { name: 'Keep Tape' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Save inventory')).toBeDisabled();
});

it('recovers from concurrent changes with a fresh review and requires another explicit save', async () => {
  vi.clearAllMocks();
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  const latest = [{ id: 'p', name: 'Hammer', quantity: 1 }];
  mocks.stream.mockResolvedValue({
    observations: [{ index: -1, name: 'Tape', status: 'new', quantity: 2 }],
  });
  vi.mocked(apiFetch)
    .mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 }))
    .mockResolvedValueOnce({ ...bin, items: latest })
    .mockResolvedValueOnce({ results: [{ id: 'cover' }] })
    .mockResolvedValueOnce({ results: [] });
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByText('Review changes'));
  fireEvent.click(await screen.findByText('Save inventory'));
  fireEvent.click(await screen.findByText('Refresh & review'));
  const save = await screen.findByText('Save inventory');
  expect(mocks.stream.mock.calls[1][0].get('description')).toBe('Added tape');
  expect(apiFetch).toHaveBeenCalledTimes(4);
  fireEvent.click(save);
  await waitFor(() => expect(mocks.showToast).toHaveBeenCalled());
  const form = vi.mocked(apiFetch).mock.calls[4][1]?.body as FormData;
  expect(JSON.parse(String(form.get('patch')))).toMatchObject({ items: latest, photoIds: ['cover'] });
});

it('does not prompt after a successful save', async () => {
  vi.clearAllMocks();
  mocks.stream.mockReset();
  mocks.stream.mockResolvedValue({
    observations: [{ index: -1, name: 'Tape', status: 'new', quantity: 2 }],
  });
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText('Save inventory');
  fireEvent.click(screen.getByText('Save inventory'));
  await waitFor(() => expect(mocks.showToast).toHaveBeenCalled());
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole('textbox')).toBeNull();
  vi.unstubAllGlobals();
});

it('explains photo and status impact even with no item changes and shows save errors beside the save button', async () => {
  vi.clearAllMocks();
  mocks.stream.mockReset();
  mocks.stream.mockResolvedValue({
    observations: [{ index: 0, name: 'Plaster', status: 'missing', quantity: null }],
  });
  vi.mocked(apiFetch).mockRejectedValueOnce(new Error('Photo limit reached'));
  const bin = {
    id: 'a',
    name: 'Tools',
    location_id: 'loc',
    items: [{ id: 'p', name: 'Plaster', quantity: null }],
  } as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Describe changes' }));
  fireEvent.click(screen.getByText('Add photo'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['a'], 'one.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByRole('button', { name: 'Review changes' });
  fireEvent.click(screen.getByText('Review changes'));
  await screen.findByText('Save inventory');
  expect(screen.getByText('No item changes')).toBeTruthy();
  expect(screen.getByText(/replaces inventory photos and updates item statuses/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Save inventory' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Photo limit reached');
  expect(alert.parentElement).toContainElement(screen.getByRole('button', { name: 'Save inventory' }));
});
