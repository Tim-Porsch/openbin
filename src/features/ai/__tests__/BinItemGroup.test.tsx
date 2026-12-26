import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BinItemGroup } from '../BinItemGroup';
import type { QueryMatch } from '../useInventoryQuery';

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
  }),
}));

vi.mock('@/features/items/itemActions', () => ({
  checkoutItemSafe: vi.fn().mockResolvedValue({ ok: true }),
  removeItemSafe: vi.fn().mockResolvedValue({ ok: true }),
  renameItemSafe: vi.fn().mockResolvedValue({ ok: true }),
  updateQuantitySafe: vi.fn().mockResolvedValue({ ok: true, quantity: null }),
}));

const baseMatch: QueryMatch = {
  bin_id: 'b1',
  name: 'Camping Gear',
  area_name: 'Garage',
  items: [
    { id: 'i1', name: 'Tent', quantity: null },
    { id: 'i2', name: 'Sleeping bag', quantity: 4 },
  ],
  total_item_count: 2,
  tags: [],
  relevance: 'name contains "camping"',
  icon: '',
  color: '#22c55e',
};

function renderGroup(match: QueryMatch, onBinClick = vi.fn()) {
  return render(
    <MemoryRouter>
      <BinItemGroup match={match} canWrite={false} onBinClick={onBinClick} />
    </MemoryRouter>,
  );
}

describe('BinItemGroup', () => {
  it('renders bin header text always', () => {
    renderGroup(baseMatch);
    expect(screen.getByText('Camping Gear')).toBeDefined();
  });

  it('hides items by default (collapsed) for non-item kinds', () => {
    renderGroup(baseMatch);
    const toggle = screen.getByRole('button', { name: /2 Gegenstände in Camping Gear anzeigen/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('auto-expands when single item match (kind=item, items.length=1)', () => {
    const match: QueryMatch = {
      ...baseMatch,
      items: [{ id: 'i1', name: 'drill', quantity: null }],
      total_item_count: 12,
      relevance: 'contains "drill"',
    };
    renderGroup(match);
    const toggle = screen.getByRole('button', { name: /1 Gegenstand in Camping Gear ausblenden/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('clicking the disclosure toggles aria-expanded and does not invoke onBinClick', () => {
    const onBinClick = vi.fn();
    renderGroup(baseMatch, onBinClick);
    const toggle = screen.getByRole('button', { name: /2 Gegenstände in Camping Gear anzeigen/i });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(onBinClick).not.toHaveBeenCalled();
  });

  it('clicking the bin name area calls onBinClick', () => {
    const onBinClick = vi.fn();
    renderGroup(baseMatch, onBinClick);
    fireEvent.click(screen.getByRole('button', { name: /Camping Gear öffnen/i }));
    expect(onBinClick).toHaveBeenCalledWith('b1', undefined);
  });

  it('renders nav-disclosure (no aria-expanded) when items empty but total > 0', () => {
    const match: QueryMatch = {
      ...baseMatch,
      items: [],
      total_item_count: 12,
    };
    renderGroup(match);
    expect(screen.queryByRole('button', { name: /anzeigen/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /ausblenden/i })).toBeNull();
    expect(screen.getByText('12 Gegenstände')).toBeDefined();
  });

  it('renders header-only (no pill) when bin has no items at all', () => {
    const match: QueryMatch = {
      ...baseMatch,
      items: [],
      total_item_count: 0,
    };
    renderGroup(match);
    expect(screen.queryByRole('button', { name: /gegenständ/i })).toBeNull();
    expect(screen.queryByText(/gegenständ/i)).toBeNull();
  });
});
