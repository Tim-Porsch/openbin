import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import type { Bin, Photo } from '@/types';
import { BinGalleryCard } from '../BinGalleryCard';
import { BinPhotoStrip } from '../BinPhotoStrip';

vi.mock('@/lib/terminology', () => ({ useTerminology: () => ({ bin: 'Kiste', bins: 'Kisten', Bins: 'Kisten' }) }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn(async () => ({ ok: true })) }));
vi.mock('../useBins', () => ({ notifyBinsChanged: vi.fn() }));
const bin = {
  id: 'a',
  name: 'Tools',
  short_code: 'ABC123',
  items: [],
  cover_photo_id: 'first',
  photo_count: 2,
  icon: '',
  color: '',
} as unknown as Bin;
const photos = ['first', 'second'].map((id) => ({ id, bin_id: 'a', filename: id })) as Photo[];
it('shows a lazy thumbnail and retains the card if the image fails', () => {
  const { container } = render(
    <MemoryRouter>
      <BinGalleryCard bin={bin} index={0} />
    </MemoryRouter>,
  );
  const img = container.querySelector('img');
  expect(img?.getAttribute('src')).toBe('/api/photos/first/thumb');
  expect(img?.getAttribute('loading')).toBe('lazy');
  fireEvent.error(img!);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByText('ABC123')).toBeTruthy();
});
it('swipes from the automatic cover, pins a photo, then restores automatic mode', async () => {
  const { rerender } = render(<BinPhotoStrip bin={bin} photos={photos} canSetCover />);
  const button = screen.getByLabelText('Foto 1 von 2 vergrößern');
  fireEvent.touchStart(button, { touches: [{ clientX: 240, clientY: 120 }] });
  fireEvent.touchEnd(button, { changedTouches: [{ clientX: 60, clientY: 125 }] });
  expect(screen.getByAltText('second')).toBeTruthy();
  fireEvent.click(screen.getByText('Als Titelbild festlegen'));
  await waitFor(() =>
    expect(apiFetch).toHaveBeenCalledWith('/api/bins/a/cover', {
      method: 'PUT',
      body: { photoId: 'second' },
    }),
  );
  rerender(
    <BinPhotoStrip
      bin={{ ...bin, cover_photo_id: 'second', pinned_photo_id: 'second' }}
      photos={photos}
      canSetCover
    />,
  );
  fireEvent.click(screen.getByText('Automatisches Titelbild'));
  expect(apiFetch).toHaveBeenLastCalledWith('/api/bins/a/cover', { method: 'PUT', body: { photoId: null } });
});
it('opens a zoomable viewer without destructive actions', () => {
  render(<BinPhotoStrip bin={bin} photos={photos} canSetCover={false} />);
  expect(screen.queryByText('Als Titelbild festlegen')).toBeNull();
  fireEvent.click(screen.getByLabelText('Foto 1 von 2 vergrößern'));
  fireEvent.click(screen.getByLabelText('Vergrößern'));
  expect(screen.getByLabelText('Verkleinern')).toBeTruthy();
  expect(screen.queryByLabelText('Foto löschen')).toBeNull();
});
