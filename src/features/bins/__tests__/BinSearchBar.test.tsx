import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Terminology } from '@/lib/terminology';
import { BinSearchBar } from '../BinSearchBar';
import { EMPTY_FILTERS } from '../useBins';

const t = {
  bin: 'Kiste',
  bins: 'Kisten',
  Bin: 'Kiste',
  Bins: 'Kisten',
  area: 'Bereich',
  areas: 'Bereiche',
  Area: 'Bereich',
  Areas: 'Bereiche',
  location: 'Standort',
  locations: 'Standorte',
  Location: 'Standort',
  Locations: 'Standorte',
} as Terminology;

describe('BinSearchBar', () => {
  it('forwards the input ref and renders the compact AI action when enabled', () => {
    const inputRef = createRef<HTMLInputElement>();
    const onAskAi = vi.fn();
    const onOpenFilter = vi.fn();
    render(
      <BinSearchBar
        inputRef={inputRef}
        search="Akkuschrauber"
        setSearch={vi.fn()}
        filters={EMPTY_FILTERS}
        setFilters={vi.fn()}
        clearAll={vi.fn()}
        areas={[]}
        getTagStyle={() => undefined}
        activeCount={0}
        hasBadges={false}
        onOpenFilter={onOpenFilter}
        onAskAi={onAskAi}
        t={t}
      />,
    );

    expect(inputRef.current).toBe(screen.getByRole('textbox', { name: 'Kisten durchsuchen' }));
    const askAi = screen.getByRole('button', { name: 'KI fragen' });
    expect(askAi.className).toContain('lg:hidden');
    fireEvent.click(askAi);
    expect(onAskAi).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Kisten filtern' }));
    expect(onOpenFilter).toHaveBeenCalledOnce();
  });

  it('omits the AI action when AI is not enabled', () => {
    render(
      <BinSearchBar
        search=""
        setSearch={vi.fn()}
        filters={EMPTY_FILTERS}
        setFilters={vi.fn()}
        clearAll={vi.fn()}
        areas={[]}
        getTagStyle={() => undefined}
        activeCount={0}
        hasBadges={false}
        onOpenFilter={vi.fn()}
        t={t}
      />,
    );

    expect(screen.queryByRole('button', { name: 'KI fragen' })).toBeNull();
  });
});
