import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { BottomNav } from '../BottomNav';

function setup(canCapture: boolean, path = '/') {
  const props = { canCapture, onNavigate: vi.fn(), onMoreClick: vi.fn(), onScanClick: vi.fn() };
  render(<MemoryRouter initialEntries={[path]}><BottomNav {...props} /></MemoryRouter>);
  return props;
}

it('keeps the camera as the last action, with no intermediate creation menu', () => {
  const { onNavigate, onScanClick } = setup(true);
  const actions = within(screen.getByRole('navigation')).getAllByRole('button');
  expect(actions).toHaveLength(4);
  expect(actions[3]).toHaveAccessibleName(/Kamera öffnen/);
  fireEvent.click(actions[3]);
  expect(onNavigate).toHaveBeenCalledWith('/capture?quick=1');
  expect(onScanClick).not.toHaveBeenCalled();
});

it('keeps scanning available without write permissions', () => {
  const { onNavigate, onScanClick } = setup(false);
  fireEvent.click(screen.getByRole('button', { name: 'Scannen' }));
  expect(onScanClick).toHaveBeenCalledOnce();
  expect(onNavigate).not.toHaveBeenCalled();
});

it.each([true, false])('always renders the same camera icon (capture=%s)', (canCapture) => {
  setup(canCapture);
  const nav = screen.getByRole('navigation');
  expect(nav.querySelector('.lucide-camera')).toBeTruthy();
  expect(nav.querySelector('.lucide-scan-line')).toBeNull();
});

it('opens search from detail, and exposes the drawer independently', () => {
  const { onNavigate, onMoreClick } = setup(true, '/bin/abc');
  fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));
  expect(onNavigate).toHaveBeenCalledWith('/bins?focus=search');
  fireEvent.click(screen.getByRole('button', { name: 'Mehr' }));
  expect(onMoreClick).toHaveBeenCalledOnce();
});
