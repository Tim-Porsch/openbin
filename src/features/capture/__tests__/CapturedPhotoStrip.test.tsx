import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CapturedPhotoStrip } from '../CapturedPhotoStrip';
import type { CapturedPhoto } from '../useCapture';

function photo(id: string): CapturedPhoto {
  return {
    id,
    blob: new Blob(['image'], { type: 'image/jpeg' }),
    thumbnailUrl: `blob:${id}`,
    status: 'uploaded',
  };
}

describe('CapturedPhotoStrip', () => {
  it('renders tappable previews for viewing and deleting each photo', () => {
    const onView = vi.fn();
    const onDelete = vi.fn();
    render(
      <CapturedPhotoStrip
        photos={[photo('p1'), photo('p2')]}
        onView={onView}
        onDelete={onDelete}
      />,
    );

    const previews = screen.getByRole('list', { name: 'Aufgenommene Fotos' });
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(previews).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 ansehen' }));
    expect(onView).toHaveBeenCalledWith('p2');
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 löschen' }));
    expect(onDelete).toHaveBeenCalledWith('p1');
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it('disables both actions while busy', () => {
    render(
      <CapturedPhotoStrip
        photos={[photo('p1')]}
        onView={vi.fn()}
        onDelete={vi.fn()}
        disabled
      />,
    );

    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Foto 1 löschen' })).toBeDisabled();
  });

  it('hides delete buttons when deleting is not offered', () => {
    render(<CapturedPhotoStrip photos={[photo('p1')]} onView={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /löschen/ })).toBeNull();
  });

  it('scrolls the horizontal container, not the w-max list, to the newest photo', () => {
    const { rerender } = render(
      <CapturedPhotoStrip photos={[photo('p1'), photo('p2')]} onView={vi.fn()} />,
    );
    const scroller = screen.getByTestId('captured-photo-strip');
    const list = screen.getByRole('list', { name: 'Aufgenommene Fotos' });
    let scrollWidth = 420;
    Object.defineProperty(scroller, 'scrollWidth', {
      configurable: true,
      get: () => scrollWidth,
    });
    Object.defineProperty(scroller, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 0,
    });

    expect(scroller.className).toContain('overflow-x-auto');
    expect(scroller.className).toContain('pointer-events-auto');
    expect(list).not.toBe(scroller);

    rerender(
      <CapturedPhotoStrip
        photos={[photo('p1'), photo('p2'), photo('p3'), photo('p4'), photo('p5')]}
        onView={vi.fn()}
      />,
    );

    expect(scroller.scrollLeft).toBe(420);

    scrollWidth = 640;
    rerender(
      <CapturedPhotoStrip
        photos={[
          photo('p1'),
          photo('p2'),
          photo('p3'),
          photo('p4'),
          photo('p5'),
          photo('p6'),
        ]}
        onView={vi.fn()}
      />,
    );
    expect(scroller.scrollLeft).toBe(640);
  });
});
