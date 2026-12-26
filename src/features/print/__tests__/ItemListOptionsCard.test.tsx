import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ItemListOptionsCard } from '../ItemListOptionsCard';
import { DEFAULT_ITEM_LIST_OPTIONS } from '../usePrintSettings';

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({ Bin: 'Kiste', bin: 'Kiste', Bins: 'Kisten', bins: 'Kisten' }),
}));

const defaultProps = {
  options: DEFAULT_ITEM_LIST_OPTIONS,
  onUpdate: vi.fn(),
  expanded: true,
  onExpandedChange: vi.fn(),
};

describe('ItemListOptionsCard', () => {
  it('renders three subsection headers when expanded', () => {
    render(<ItemListOptionsCard {...defaultProps} />);
    expect(screen.getByText('Kopfzeile')).toBeTruthy();
    expect(screen.getByText('Inhalt')).toBeTruthy();
    expect(screen.getByText('Layout')).toBeTruthy();
  });

  it('renders every header toggle', () => {
    render(<ItemListOptionsCard {...defaultProps} />);
    expect(screen.getByRole('checkbox', { name: 'QR-Code' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Symbol & Farbe' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Bereichspfad' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Kiste-Code' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Gegenstandsanzahl' })).toBeTruthy();
  });

  it('renders every content toggle', () => {
    render(<ItemListOptionsCard {...defaultProps} />);
    expect(screen.getByRole('checkbox', { name: 'Checkboxen' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Menge' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Notizspalte zum Schreiben' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Kiste-Notizen' })).toBeTruthy();
  });

  it('renders layout toggle and blank-rows stepper', () => {
    render(<ItemListOptionsCard {...defaultProps} />);
    expect(screen.getByRole('checkbox', { name: 'Abwechselnde Zeilenfärbung' })).toBeTruthy();
    expect(screen.getByText('Leere Zeilen am Ende')).toBeTruthy();
    // Stepper shows the current value
    expect(screen.getByText('5')).toBeTruthy();
  });

  it('calls onUpdate with the right key when a header toggle is clicked', () => {
    const onUpdate = vi.fn();
    render(<ItemListOptionsCard {...defaultProps} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'QR-Code' }));
    expect(onUpdate).toHaveBeenCalledWith('showQrCode', false);
  });

  it('calls onUpdate with showNotesColumn when the write-in toggle is clicked', () => {
    const onUpdate = vi.fn();
    render(<ItemListOptionsCard {...defaultProps} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Notizspalte zum Schreiben' }));
    expect(onUpdate).toHaveBeenCalledWith('showNotesColumn', false);
  });

  it('increments blankRowCount through the stepper', () => {
    const onUpdate = vi.fn();
    render(<ItemListOptionsCard {...defaultProps} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: /leere zeilen am ende erhöhen/i }));
    expect(onUpdate).toHaveBeenCalledWith('blankRowCount', 6);
  });

  it('disables the decrement button when blankRowCount is 0', () => {
    const onUpdate = vi.fn();
    render(
      <ItemListOptionsCard
        {...defaultProps}
        options={{ ...DEFAULT_ITEM_LIST_OPTIONS, blankRowCount: 0 }}
        onUpdate={onUpdate}
      />,
    );
    const dec = screen.getByRole('button', { name: /leere zeilen am ende verringern/i }) as HTMLButtonElement;
    expect(dec.disabled).toBe(true);
  });

  it('collapses when expanded=false', () => {
    render(<ItemListOptionsCard {...defaultProps} expanded={false} />);
    expect(screen.queryByText('Kopfzeile')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'QR-Code' })).toBeNull();
  });
});
