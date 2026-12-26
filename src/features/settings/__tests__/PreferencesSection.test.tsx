import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setItemPageSize } from '@/features/bins/useItemPageSize';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { PreferencesSection } from '../sections/PreferencesSection';

vi.mock('@/lib/theme', () => ({
  useTheme: vi.fn(() => ({
    theme: 'light',
    preference: 'auto',
    setThemePreference: vi.fn(),
  })),
}));

vi.mock('@/lib/userPreferences', async () => {
  const actual = await vi.importActual<typeof import('@/lib/userPreferences')>(
    '@/lib/userPreferences',
  );
  return {
    ...actual,
    useUserPreferences: vi.fn(() => ({
      preferences: {
        keyboard_shortcuts_enabled: true,
        usage_tracking_scan: true,
        usage_tracking_manual_lookup: true,
        usage_tracking_view: true,
        usage_tracking_modify: true,
        usage_granularity: 'weekly',
      },
      updatePreferences: vi.fn(),
    })),
  };
});

vi.mock('@/lib/dashboardSettings', async () => {
  const actual = await vi.importActual<typeof import('@/lib/dashboardSettings')>(
    '@/lib/dashboardSettings',
  );
  return {
    ...actual,
    useDashboardSettings: vi.fn(() => ({
      settings: {
        showStats: true,
        showNeedsOrganizing: true,
        showSavedViews: true,
        showPinnedBins: true,
        showRecentlyScanned: true,
        showCheckouts: true,
        showActivity: true,
        showTimestamps: false,
        recentBinsCount: 10,
      },
      updateSettings: vi.fn(),
    })),
  };
});

vi.mock('@/lib/terminology', () => ({
  useTerminology: vi.fn(() => ({
    bin: 'Kiste',
    Bin: 'Kiste',
    bins: 'Kisten',
    Bins: 'Kisten',
    location: 'Standort',
    Location: 'Standort',
    locations: 'Standorte',
    Locations: 'Standorte',
    area: 'Bereich',
    Area: 'Bereich',
    areas: 'Bereiche',
    Areas: 'Bereiche',
  })),
}));

const KEY = STORAGE_KEYS.ITEM_PAGE_SIZE;

beforeEach(() => {
  localStorage.clear();
  setItemPageSize(25);
  localStorage.removeItem(KEY);
});

afterEach(() => {
  localStorage.clear();
});

describe('PreferencesSection — Display section', () => {
  it('shows the current selection on the closed trigger', () => {
    render(<PreferencesSection />);
    const trigger = screen.getByLabelText('Gegenstände pro Kiste-Seite');
    expect(trigger.textContent).toContain('25 pro Seite');
  });

  it('opens a listbox with all five options when clicked', () => {
    render(<PreferencesSection />);
    fireEvent.click(screen.getByLabelText('Gegenstände pro Kiste-Seite'));
    const listbox = screen.getByRole('listbox');
    const options = within(listbox).getAllByRole('option');
    expect(options).toHaveLength(5);
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      '10 pro Seite',
      '25 pro Seite',
      '50 pro Seite',
      '100 pro Seite',
      'Alle auf einer Seite',
    ]);
  });

  it('marks 25 as the default selected option', () => {
    render(<PreferencesSection />);
    fireEvent.click(screen.getByLabelText('Gegenstände pro Kiste-Seite'));
    const listbox = screen.getByRole('listbox');
    const twentyFive = within(listbox)
      .getAllByRole('option')
      .find((o) => o.textContent?.includes('25 pro Seite')) as HTMLElement;
    expect(twentyFive.getAttribute('aria-selected')).toBe('true');
  });

  it('clicking "10 pro Seite" writes to localStorage and updates the trigger', () => {
    render(<PreferencesSection />);
    fireEvent.click(screen.getByLabelText('Gegenstände pro Kiste-Seite'));
    const ten = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .find((o) => o.textContent?.includes('10 pro Seite')) as HTMLElement;

    fireEvent.click(ten);

    expect(localStorage.getItem(KEY)).toBe('10');
    expect(screen.getByLabelText('Gegenstände pro Kiste-Seite').textContent).toContain('10 pro Seite');
  });

  it('clicking "Alle auf einer Seite" persists the sentinel value', () => {
    render(<PreferencesSection />);
    fireEvent.click(screen.getByLabelText('Gegenstände pro Kiste-Seite'));
    const all = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .find((o) => o.textContent?.includes('Alle auf einer Seite')) as HTMLElement;

    fireEvent.click(all);

    expect(localStorage.getItem(KEY)).toBe('all');
  });
});
