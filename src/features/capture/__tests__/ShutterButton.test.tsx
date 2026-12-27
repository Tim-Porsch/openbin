import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShutterButton } from '../ShutterButton';

describe('ShutterButton', () => {
  it('keeps a 68px visible lens inside a 96px hit target', () => {
    render(<ShutterButton onClick={vi.fn()} showAccentRing={false} />);
    const button = screen.getByRole('button', { name: 'Foto aufnehmen' });
    const visible = button.firstElementChild as HTMLElement;

    expect(button.className).toContain('h-24');
    expect(button.className).toContain('w-24');
    expect(visible.className).toContain('h-[68px]');
    expect(visible.className).toContain('w-[68px]');
  });

  it('fires the click handler and keeps disabled and accent states', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <ShutterButton onClick={onClick} showAccentRing dataTour="capture-camera" />,
    );
    const button = screen.getByRole('button', { name: 'Foto aufnehmen' });

    expect(button.getAttribute('data-tour')).toBe('capture-camera');
    expect(button.querySelector('.ring-\\[var\\(--accent\\)\\]')).toBeTruthy();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<ShutterButton onClick={onClick} showAccentRing={false} disabled />);
    expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeDisabled();
  });
});
