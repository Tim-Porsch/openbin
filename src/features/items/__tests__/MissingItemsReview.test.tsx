import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import { Events, notify } from '@/lib/eventBus';
import { MissingItemsReview } from '../MissingItemsReview';

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }));
vi.mock('@/lib/eventBus', () => ({ Events: { BINS: 'bins' }, notify: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

const item = {
  id: 'a', name: 'Tape', quantity: 3, bin_id: 'b1', bin_name: 'Tools',
  bin_color: '', bin_icon: '', area_name: 'Shelf A', bin_short_code: 'ABC123',
  missed: 3.5, confirmed: 0, last_seen: null,
};

it('groups by bin ID rather than name, keeps the physical locator, and hides mutations for viewers', () => {
  render(
    <MemoryRouter>
      <MissingItemsReview
        items={[item, { ...item, id: 'b', name: 'Drill' }, { ...item, id: 'c', bin_id: 'b2', bin_short_code: 'XYZ789' }]}
        query=""
        canWrite={false}
      />
    </MemoryRouter>,
  );
  expect(screen.getAllByRole('heading')).toHaveLength(2);
  expect(screen.getByText('Shelf A · ABC123')).toBeInTheDocument();
  expect(screen.getByText('Shelf A · XYZ789')).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('confirms only the item seen and refreshes the queue if another user already resolved it', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(Object.assign(new Error('Already resolved'), { status: 409 }));
  render(
    <MemoryRouter>
      <MissingItemsReview items={[item, { ...item, id: 'b', name: 'Drill' }]} query="" canWrite />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Found Drill' }));
  expect(apiFetch).toHaveBeenCalledWith('/api/bins/b1/inventory/missing', {
    method: 'POST', body: { action: 'confirm', ids: ['b'] },
  });
  await waitFor(() => expect(notify).toHaveBeenCalledWith(Events.BINS));
});
