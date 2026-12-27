import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CapturedPhotoGallery } from '../CapturedPhotoGallery';
import type { CapturedPhoto } from '../useCapture';

function photo(id: string): CapturedPhoto {
  return {
    id,
    blob: new Blob(['image'], { type: 'image/jpeg' }),
    thumbnailUrl: `blob:${id}`,
    status: 'uploaded',
  };
}

function mockScrollerWidth(scroller: HTMLElement, width = 300) {
  Object.defineProperty(scroller, 'clientWidth', {
    configurable: true,
    value: width,
  });
}

describe('CapturedPhotoGallery', () => {
  it('shows view and delete actions for each photo and position dots', () => {
    const onView = vi.fn();
    const onDelete = vi.fn();
    render(
      <CapturedPhotoGallery
        photos={[photo('p1'), photo('p2'), photo('p3')]}
        onView={onView}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 2 ansehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 3 ansehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 1 anzeigen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Foto 3 anzeigen' })).toBeTruthy();
    // Newest photo is active initially.
    expect(screen.getByRole('button', { name: 'Foto 3 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 ansehen' }));
    expect(onView).toHaveBeenCalledWith('p2');

    fireEvent.click(screen.getByRole('button', { name: 'Foto 2 löschen' }));
    expect(onDelete).toHaveBeenCalledWith('p2');
  });

  it('tracks native horizontal swipes through scroll position', () => {
    render(
      <CapturedPhotoGallery
        photos={[photo('p1'), photo('p2'), photo('p3')]}
        onView={vi.fn()}
      />,
    );
    const scroller = screen.getByTestId('captured-photo-gallery');
    mockScrollerWidth(scroller);

    scroller.scrollLeft = 300;
    fireEvent.scroll(scroller);

    expect(screen.getByRole('button', { name: 'Foto 2 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );

    scroller.scrollLeft = 600;
    fireEvent.scroll(scroller);
    expect(screen.getByRole('button', { name: 'Foto 3 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('jumps to a photo when a position dot is tapped', () => {
    render(
      <CapturedPhotoGallery
        photos={[photo('p1'), photo('p2'), photo('p3')]}
        onView={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Foto 1 anzeigen' }));

    expect(screen.getByRole('button', { name: 'Foto 1 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('scrolls a newly added photo into view', () => {
    const { rerender } = render(
      <CapturedPhotoGallery photos={[photo('p1'), photo('p2')]} onView={vi.fn()} />,
    );
    const scroller = screen.getByTestId('captured-photo-gallery');
    mockScrollerWidth(scroller);

    rerender(
      <CapturedPhotoGallery
        photos={[photo('p1'), photo('p2'), photo('p3')]}
        onView={vi.fn()}
      />,
    );

    expect(scroller.scrollLeft).toBe(600);
    expect(screen.getByRole('button', { name: 'Foto 3 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('clamps to the previous photo after the active last photo is removed', () => {
    const { rerender } = render(
      <CapturedPhotoGallery
        photos={[photo('p1'), photo('p2'), photo('p3')]}
        onView={vi.fn()}
      />,
    );
    const scroller = screen.getByTestId('captured-photo-gallery');
    mockScrollerWidth(scroller);
    scroller.scrollLeft = 600;
    fireEvent.scroll(scroller);

    rerender(
      <CapturedPhotoGallery photos={[photo('p1'), photo('p2')]} onView={vi.fn()} />,
    );

    expect(scroller.scrollLeft).toBe(300);
    expect(screen.getByRole('button', { name: 'Foto 2 anzeigen' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('disables actions while busy and hides delete buttons when deleting is not offered', () => {
    const { rerender } = render(
      <CapturedPhotoGallery
        photos={[photo('p1')]}
        onView={vi.fn()}
        onDelete={vi.fn()}
        disabled
      />,
    );

    expect(screen.getByRole('button', { name: 'Foto 1 ansehen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Foto 1 löschen' })).toBeDisabled();

    rerender(<CapturedPhotoGallery photos={[photo('p1')]} onView={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /löschen/ })).toBeNull();
  });
});
