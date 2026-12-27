import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CapturedPhotoViewer } from '../CapturedPhotoViewer';
import type { CapturedPhoto } from '../useCapture';

function photo(id: string): CapturedPhoto {
  return {
    id,
    blob: new Blob(['image'], { type: 'image/jpeg' }),
    thumbnailUrl: `blob:${id}`,
    status: 'uploaded',
  };
}

const photos = [photo('p1'), photo('p2'), photo('p3')];

describe('CapturedPhotoViewer', () => {
  it('opens at the selected photo and navigates with previous/next controls', () => {
    render(
      <CapturedPhotoViewer
        photos={photos}
        initialPhotoId="p2"
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Foto 2 von 3' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p2',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nächstes Foto' }));
    expect(screen.getByRole('dialog', { name: 'Foto 3 von 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nächstes Foto' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Vorheriges Foto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vorheriges Foto' }));
    expect(screen.getByRole('dialog', { name: 'Foto 1 von 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vorheriges Foto' })).toBeDisabled();
  });

  it('deletes the current photo and closes with back or Escape', () => {
    const onDelete = vi.fn();
    const onClose = vi.fn();
    render(
      <CapturedPhotoViewer
        photos={photos}
        initialPhotoId="p1"
        onClose={onClose}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foto löschen' }));
    expect(onDelete).toHaveBeenCalledWith('p1');

    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('swipes through photos horizontally and updates the active label', () => {
    render(
      <CapturedPhotoViewer
        photos={photos}
        initialPhotoId="p1"
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const carousel = screen.getByTestId('captured-photo-viewer-carousel');
    Object.defineProperty(carousel, 'clientWidth', { configurable: true, value: 300 });

    carousel.scrollLeft = 300;
    fireEvent.scroll(carousel);

    expect(screen.getByRole('dialog', { name: 'Foto 2 von 3' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p2',
    );

    carousel.scrollLeft = 600;
    fireEvent.scroll(carousel);
    expect(screen.getByRole('dialog', { name: 'Foto 3 von 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nächstes Foto' })).toBeDisabled();
  });

  it('clamps to the previous photo when the displayed last photo disappears', () => {
    const { rerender } = render(
      <CapturedPhotoViewer
        photos={photos}
        initialPhotoId="p3"
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Foto 3 von 3' })).toBeTruthy();
    rerender(
      <CapturedPhotoViewer
        photos={photos.slice(0, 2)}
        initialPhotoId="p3"
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Foto 2 von 2' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Aufgenommenes Foto' }).getAttribute('src')).toBe(
      'blob:p2',
    );
  });
});
