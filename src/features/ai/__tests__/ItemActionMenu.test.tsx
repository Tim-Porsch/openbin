import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ItemActionMenu } from '../ItemActionMenu';

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
  }),
}));


describe('ItemActionMenu', () => {
  const defaults = {
    onOpenBin: vi.fn(),
    onCheckout: vi.fn(),
    onAdjustQuantity: vi.fn(),
    onRename: vi.fn(),
    onRemove: vi.fn(),
    canWrite: true,
    isTrashed: false,
  };

  it('is closed by default', () => {
    render(<ItemActionMenu {...defaults} />);
    expect(screen.queryByText('Ausleihen')).toBeNull();
  });

  it('opens on trigger click and shows all 5 actions when canWrite', () => {
    render(<ItemActionMenu {...defaults} />);
    fireEvent.click(screen.getByRole('button', { name: /aktionen/i }));
    expect(screen.getByText('Kiste öffnen')).toBeDefined();
    expect(screen.getByText('Ausleihen')).toBeDefined();
    expect(screen.getByText('Menge anpassen')).toBeDefined();
    expect(screen.getByText('Umbenennen')).toBeDefined();
    expect(screen.getByText('Entfernen')).toBeDefined();
  });

  it('shows only Open bin when canWrite is false', () => {
    render(<ItemActionMenu {...defaults} canWrite={false} />);
    fireEvent.click(screen.getByRole('button', { name: /aktionen/i }));
    expect(screen.getByText('Kiste öffnen')).toBeDefined();
    expect(screen.queryByText('Ausleihen')).toBeNull();
    expect(screen.queryByText('Entfernen')).toBeNull();
  });

  it('shows only Restore & open when isTrashed', () => {
    render(<ItemActionMenu {...defaults} isTrashed onRestoreBin={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /aktionen/i }));
    expect(screen.getByText(/Wiederherstellen/i)).toBeDefined();
    expect(screen.queryByText('Ausleihen')).toBeNull();
  });

  it('invokes onCheckout when the Checkout menu item is clicked', () => {
    const onCheckout = vi.fn();
    render(<ItemActionMenu {...defaults} onCheckout={onCheckout} />);
    fireEvent.click(screen.getByRole('button', { name: /aktionen/i }));
    fireEvent.click(screen.getByText('Ausleihen'));
    expect(onCheckout).toHaveBeenCalled();
  });

  it('closes menu after action is chosen', () => {
    render(<ItemActionMenu {...defaults} />);
    fireEvent.click(screen.getByRole('button', { name: /aktionen/i }));
    fireEvent.click(screen.getByText('Ausleihen'));
    expect(screen.queryByText('Kiste öffnen')).toBeNull();
  });
});
