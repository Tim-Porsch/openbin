import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import type { Bin } from '@/types';
import { InventoryUpdate } from '../InventoryUpdate';

const mocks = vi.hoisted(() => ({ showToast: vi.fn(), stream: vi.fn(), cancel: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn(async () => ({ undo: 'restore' })) }));
vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));
vi.mock('../useBins', () => ({ notifyBinsChanged: vi.fn() }));
vi.mock('@/features/photos/usePhotos', () => ({ notifyPhotosChanged: vi.fn() }));
vi.mock('@/features/ai/useAiStream', () => ({
  useAiStream: () => ({ stream: mocks.stream, clear: vi.fn(), cancel: mocks.cancel }),
}));

it('keeps full accessible names while showing compact mobile labels', () => {
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  const update = screen.getByRole('button', { name: 'Bestand aktualisieren' });
  const describe = screen.getByRole('button', { name: 'Änderungen beschreiben' });
  expect(update).toHaveTextContent('Foto-Update');
  expect(update).toHaveTextContent('Bestand aktualisieren');
  expect(describe).toHaveTextContent('Beschreiben');
  expect(describe).toHaveTextContent('Änderungen beschreiben');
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
  fireEvent.click(screen.getByRole('button', { name: 'Bestand aktualisieren' }));
  const files = [
    new File(['a'], 'one.jpg', { type: 'image/jpeg' }),
    new File(['b'], 'two.jpg', { type: 'image/jpeg' }),
  ];
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files } });
  const keep = await screen.findByRole('button', { name: 'Behalten Plaster' });
  expect(keep.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('Teilansicht')).toBeTruthy();
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['c'], 'three.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByText('Teilansicht');
  expect(mocks.stream.mock.calls[1][0].getAll('photos')).toHaveLength(3);
  expect(mocks.stream.mock.calls[0][0].getAll('photos')).toHaveLength(2);
  expect(mocks.stream.mock.calls[0][0].has('photoIds')).toBe(false);
  expect(apiFetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Entfernen Plaster' }));
  expect(screen.getByText(/1 Gegenstand.*vorher → 0 danach/)).toBeTruthy();
  fireEvent.click(screen.getByText('Bestand speichern'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  const field = await screen.findByRole('textbox');
  expect(document.activeElement).toBe(field);
  const description = 'Spachtelmasse aufgebraucht, zwei Rollen Klebeband dazu.';
  fireEvent.change(field, { target: { value: description } });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  await screen.findByText('Vorgeschlagene Entfernungen (1)');
  expect(screen.queryByText('Knife')).toBeNull();
  expect(mocks.stream.mock.calls[0][0].get('description')).toBe(description);
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.click(await screen.findByRole('button', { name: /zurück|abbrechen/i }));
  expect(await screen.findByText('Vorgeschlagene Entfernungen (1)')).toBeInTheDocument();
  expect(screen.getByText(description)).toBeInTheDocument();
  expect(mocks.stream).toHaveBeenCalledTimes(1);
  expect(apiFetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Bestand speichern'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  const description = 'Der Handschuh gehört nicht dazu.';
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: description } });
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['a'], 'one.jpg', { type: 'image/jpeg' })] },
  });
  fireEvent.click(await screen.findByText('Änderungen prüfen'));
  await screen.findByText('Teilansicht');
  const body = mocks.stream.mock.calls[0][0];
  expect(body.get('description')).toBe(description);
  expect(body.has('photo')).toBe(true);
  fireEvent.click(screen.getByText('Beschreibung bearbeiten'));
  expect((await screen.findByRole('textbox') as HTMLTextAreaElement).value).toBe(description);
  expect(screen.queryByText('Bestand speichern')).toBeNull();
  expect(apiFetch).not.toHaveBeenCalled();
});

it('removes an individual photo at the cap, invalidates the old review and analyzes the retaken set', async () => {
  vi.clearAllMocks();
  mocks.stream.mockReset();
  mocks.stream.mockResolvedValue({ observations: [] });
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  const names = ['one.jpg', 'two.jpg', 'three.jpg', 'four.jpg', 'five.jpg'];
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: names.map((name) => new File([name], name, { type: 'image/jpeg' })) },
  });
  await screen.findByRole('button', { name: 'Änderungen prüfen' });
  expect(screen.getAllByRole('button', { name: /^Foto \d+ entfernen/ })).toHaveLength(5);
  expect(screen.queryByText('Add photo')).toBeNull();
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  await screen.findByText('Bestand speichern');
  fireEvent.click(screen.getByRole('button', { name: 'Foto 2 entfernen' }));
  expect(screen.queryByText('Bestand speichern')).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Foto \d+ entfernen/ })).toHaveLength(4);
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['new'], 'new.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByRole('button', { name: 'Änderungen prüfen' });
  expect(screen.getAllByRole('button', { name: /^Foto \d+ entfernen/ })).toHaveLength(5);
  fireEvent.click(screen.getByText('Änderungen prüfen'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: {
      files: [
        new File(['a'], 'one.jpg', { type: 'image/jpeg' }),
        new File(['b'], 'two.jpg', { type: 'image/jpeg' }),
      ],
    },
  });
  await screen.findByRole('button', { name: 'Änderungen prüfen' });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  await screen.findByText(/Inhalt wird erkannt/);
  fireEvent.click(screen.getByRole('button', { name: 'Foto 1 entfernen' }));
  await act(async () => {
    resolveStream({
      observations: [{ index: -1, name: 'Ghost', status: 'new', quantity: null }],
    });
  });
  expect(mocks.cancel).toHaveBeenCalled();
  expect(screen.queryByText('Ghost')).toBeNull();
  expect(screen.queryByText('Bestand speichern')).toBeNull();
  expect(screen.getByText('Änderungen prüfen')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^Foto \d+ entfernen/ })).toHaveLength(1);
});

it('confirms before dismissing an unsaved draft from Cancel, backdrop and Escape', () => {
  vi.clearAllMocks();
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  const bin = { id: 'a', name: 'Tools', location_id: 'loc', items: [] } as unknown as Bin;
  render(<MemoryRouter><InventoryUpdate bin={bin} photoIds={[]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('textbox')).toBeTruthy();
  fireEvent.click(document.querySelector('[role="presentation"]')!);
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('textbox')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('textbox')).toBeTruthy();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'More tape and nails' } });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  const tape = await screen.findByLabelText('Menge für Tape');
  for (const value of ['', '0', '1.5', '1000000']) {
    fireEvent.change(tape, { target: { value } });
    expect(screen.getByText('Bestand speichern')).toBeDisabled();
  }
  fireEvent.change(tape, { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('Menge für Nails'), { target: { value: '12' } });
  fireEvent.click(screen.getByText('Bestand speichern'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Used tape' } });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  fireEvent.click(await screen.findByRole('button', { name: 'Behalten Tape' }));
  fireEvent.click(screen.getByText('Beschreibung bearbeiten'));
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  expect(await screen.findByRole('button', { name: 'Behalten Tape' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Bestand speichern')).toBeDisabled();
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  fireEvent.click(await screen.findByText('Bestand speichern'));
  fireEvent.click(await screen.findByText('Aktualisieren & prüfen'));
  const save = await screen.findByText('Bestand speichern');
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Added tape' } });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  await screen.findByText('Bestand speichern');
  fireEvent.click(screen.getByText('Bestand speichern'));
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
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen beschreiben' }));
  fireEvent.click(screen.getByText('Foto hinzufügen'));
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['a'], 'one.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByRole('button', { name: 'Änderungen prüfen' });
  fireEvent.click(screen.getByText('Änderungen prüfen'));
  await screen.findByText('Bestand speichern');
  expect(screen.getByText('Keine Änderungen an Gegenständen')).toBeTruthy();
  expect(screen.getByText(/Bestandsfotos ersetzt und Gegenstandsstatus aktualisiert/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Bestand speichern' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Photo limit reached');
  expect(alert.parentElement).toContainElement(screen.getByRole('button', { name: 'Bestand speichern' }));
});
