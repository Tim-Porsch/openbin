import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Bin, BinItem } from '@/types';
import { BinCard } from '../BinCard';
import { BinCompactCard } from '../BinCompactCard';
import { BinGalleryCard } from '../BinGalleryCard';
import { BinItemMatchPreview, getMatchingItems } from '../BinItemMatchPreview';

vi.mock('../useBinCardInteraction', () => ({
  useBinCardInteraction: () => ({
    handleClick: vi.fn(),
    handleKeyDown: vi.fn(),
    longPress: {
      onTouchStart: vi.fn(),
      onTouchEnd: vi.fn(),
      onTouchMove: vi.fn(),
      onContextMenu: vi.fn(),
    },
  }),
}));

let nextItemId = 0;

function makeItem(name: string, quantity: number | null = null): BinItem {
  nextItemId += 1;
  return { id: `item-${nextItemId}`, name, quantity };
}

function makeBin(overrides: Partial<Bin> = {}): Bin {
  return {
    id: 'bin-1',
    short_code: 'BIN1',
    location_id: 'loc1',
    name: 'Tools',
    area_id: null,
    area_name: 'Garage',
    items: [],
    notes: '',
    tags: [],
    icon: 'package',
    color: '',
    card_style: '',
    created_by: 'u1',
    created_by_name: 'User',
    visibility: 'location',
    custom_fields: {},
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
    ...overrides,
  };
}

const matchingItems = () => [
  makeItem('Hammer', 2),
  makeItem('Hammer bits', 12),
  makeItem('Hammer drill', null),
  makeItem('Nails', 100),
];

describe('getMatchingItems', () => {
  it('matches item names by case-insensitive substring', () => {
    const items = [
      makeItem('Hammer'),
      makeItem('Nails'),
      makeItem('Sledgehammer'),
      makeItem('HAMMER drill'),
      makeItem('Fahrradschloss'),
      makeItem('Überraschung'),
    ];
    expect(getMatchingItems(items, '  hammer ').map((item) => item.name)).toEqual([
      'Hammer',
      'Sledgehammer',
      'HAMMER drill',
    ]);
    expect(getMatchingItems(items, 'schloss').map((item) => item.name)).toEqual(['Fahrradschloss']);
    expect(getMatchingItems(items, 'ÜBER').map((item) => item.name)).toEqual(['Überraschung']);
  });

  it('returns no matches for blank queries or missing items', () => {
    const items = [makeItem('Hammer')];
    expect(getMatchingItems(items, '   ')).toEqual([]);
    expect(getMatchingItems(undefined, 'hammer')).toEqual([]);
  });
});

describe('BinItemMatchPreview', () => {
  it('renders matching names, quantities, highlights and a concise overflow count', () => {
    const items = matchingItems();
    const matches = getMatchingItems(items, 'hammer');
    const { container } = render(<BinItemMatchPreview matches={matches} query="hammer" />);
    const list = screen.getByRole('list', { name: 'Matching items' });

    expect(list.textContent).toContain('Hammer');
    expect(list.textContent).toContain('Hammer bits');
    expect(list.textContent).not.toContain('Hammer drill');
    expect(list.textContent).not.toContain('Nails');
    expect(screen.getByText('×2')).toBeInTheDocument();
    expect(screen.getByText('×12')).toBeInTheDocument();
    expect(screen.getByText(', quantity 2')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('1 more matching item')).toBeInTheDocument();
    expect(container.querySelectorAll('mark')).toHaveLength(2);
  });

  it('renders nothing for metadata-only matches', () => {
    const { container } = render(
      <BinItemMatchPreview matches={getMatchingItems(matchingItems(), 'garage')} query="garage" />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe('bin card matching item previews', () => {
  it('shows the preview and accessible description in BinCard only when items match', () => {
    const bin = makeBin({ items: matchingItems() });
    const { unmount } = render(<BinCard bin={bin} index={0} searchQuery="hammer" />);

    const preview = screen.getByRole('list', { name: 'Matching items' });
    expect(preview.textContent).toContain('Hammer');
    expect(preview.textContent).toContain('×2');
    expect(preview.textContent).not.toContain('Nails');
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tools' })).toHaveAttribute('aria-describedby', preview.id);
    unmount();

    render(<BinCard bin={bin} index={0} searchQuery="garage" />);
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    expect(screen.queryByText('Nails')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tools' })).not.toHaveAttribute('aria-describedby');
  });

  it('keeps the no-search BinCard summary unchanged', () => {
    render(<BinCard bin={makeBin({ items: [makeItem('Hammer', 2), makeItem('Nails', 100)] })} index={0} />);
    expect(screen.getByText('Hammer, Nails')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    expect(screen.queryByText('×2')).toBeNull();
  });

  it('shows the preview in BinCompactCard on search without changing the no-search layout', () => {
    const bin = makeBin({ items: matchingItems() });
    const { unmount } = render(<BinCompactCard bin={bin} index={0} searchQuery="hammer" />);

    const preview = screen.getByRole('list', { name: 'Matching items' });
    expect(preview.textContent).toContain('Hammer');
    expect(preview.textContent).toContain('×2');
    expect(preview.textContent).not.toContain('Nails');
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tools' })).toHaveAttribute('aria-describedby', preview.id);
    unmount();

    const { unmount: unmountNoSearch } = render(<BinCompactCard bin={bin} index={0} />);
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    expect(screen.queryByText('Hammer')).toBeNull();
    expect(screen.queryByText('Nails')).toBeNull();
    unmountNoSearch();

    render(<BinCompactCard bin={makeBin({ name: 'Garage', items: [makeItem('Nails', 100)] })} index={0} searchQuery="garage" />);
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    expect(screen.queryByText('Nails')).toBeNull();
  });

  it('shows the preview in BinGalleryCard while keeping the no-search item count', () => {
    const bin = makeBin({ items: matchingItems() });
    const { unmount } = render(<BinGalleryCard bin={bin} index={0} searchQuery="hammer" />);

    const preview = screen.getByRole('list', { name: 'Matching items' });
    expect(preview.textContent).toContain('Hammer');
    expect(preview.textContent).toContain('×2');
    expect(preview.textContent).not.toContain('Nails');
    expect(screen.getByText('+1')).toBeInTheDocument();
    unmount();

    const { unmount: unmountNoSearch } = render(<BinGalleryCard bin={bin} index={0} />);
    expect(screen.getByText('4 items')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    unmountNoSearch();

    render(<BinGalleryCard bin={makeBin({ name: 'Garage', items: [makeItem('Nails', 100)] })} index={0} searchQuery="garage" />);
    expect(screen.queryByRole('list', { name: 'Matching items' })).toBeNull();
    expect(screen.queryByText('Nails')).toBeNull();
  });
});
