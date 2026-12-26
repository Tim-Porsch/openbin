import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BinAiFillSection } from '../BinAiFillSection';

function renderSection(overrides: Partial<React.ComponentProps<typeof BinAiFillSection>> = {}) {
  const props: React.ComponentProps<typeof BinAiFillSection> = {
    analyzing: false,
    analyzeError: null,
    analyzeMode: 'idle',
    analyzePartialText: '',
    confirmPhase: 'idle',
    cancelAnalyze: vi.fn(),
    aiReady: true,
    showAi: true,
    photos: [],
    name: '',
    items: [],
    filledCount: 0,
    onAnalyze: vi.fn(),
    onReanalyze: vi.fn(),
    onConfigureAi: vi.fn(),
    ...overrides,
  };
  return { ...render(<BinAiFillSection {...props} />), props };
}

describe('BinAiFillSection', () => {
  it('renders Populate using AI and calls onAnalyze when clicked', () => {
    const onAnalyze = vi.fn();
    renderSection({ photos: [new File(['img'], 'a.jpg', { type: 'image/jpeg' })], onAnalyze });

    const button = screen.getByRole('button', { name: /Mit KI ausfüllen/i });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });

  it('disables Populate using AI when no photos are attached', () => {
    renderSection({ photos: [] });

    expect(screen.getByRole('button', { name: /Mit KI ausfüllen/i })).toBeDisabled();
  });

  it('shows the error card when analysis fails', () => {
    renderSection({ analyzeError: 'Something went wrong' });
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });

  it('shows success banner plus a full-width Populate using AI button that calls onAnalyze', () => {
    const onAnalyze = vi.fn();
    renderSection({
      filledCount: 2,
      photos: [new File(['img'], 'a.jpg', { type: 'image/jpeg' })],
      onAnalyze,
    });

    expect(screen.getByText(/KI hat 2 Felder ausgefüllt/i)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /Mit KI ausfüllen/i });
    expect(button).toBeEnabled();
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('min-h-[44px]');
    fireEvent.click(button);
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });

  it('disables the success-state Populate using AI button when no photos are attached', () => {
    renderSection({ filledCount: 1, photos: [] });

    expect(screen.getByText(/KI hat 1 Feld ausgefüllt/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mit KI ausfüllen/i })).toBeDisabled();
  });

  it('does not duplicate Populate using AI in the normal ready state', () => {
    renderSection({ photos: [new File(['img'], 'a.jpg', { type: 'image/jpeg' })] });

    expect(screen.getAllByRole('button', { name: /Mit KI ausfüllen/i })).toHaveLength(1);
  });
});
