import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { PhotoGroupingGrid } from '../PhotoGroupingGrid';
import {
  type BulkAddState,
  createGroupFromPhoto,
  createPhoto,
  initialState,
  type Photo,
} from '../useBulkGroupAdd';

vi.mock('@/features/areas/AreaPicker', () => ({
  AreaPicker: () => <div data-testid="area-picker" />,
}));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

function makeFile(name = 'a.jpg'): File {
  return new File([''], name, { type: 'image/jpeg' });
}

function makeStateWithPhotos(count: number): BulkAddState {
  let state = initialState;
  for (let i = 0; i < count; i++) {
    const p = createPhoto(makeFile(`a${i}.jpg`));
    state = { ...state, groups: [...state.groups, createGroupFromPhoto(p, null)] };
  }
  return state;
}

function makeGroupedState(groupSizes: number[]): BulkAddState {
  let state = initialState;
  for (const size of groupSizes) {
    const photos: Photo[] = Array.from({ length: size }, (_, i) =>
      createPhoto(makeFile(`p${i}.jpg`)),
    );
    const grp = createGroupFromPhoto(photos[0], null);
    state = { ...state, groups: [...state.groups, { ...grp, photos }] };
  }
  return state;
}

function renderGrid(
  state: BulkAddState,
  props: Partial<React.ComponentProps<typeof PhotoGroupingGrid>> = {},
) {
  return render(
    <ToastProvider>
      <PhotoGroupingGrid
        state={state}
        dispatch={vi.fn()}
        effectiveMax={20}
        locationId="loc-1"
        fileInputRef={{ current: null }}
        onAddMore={vi.fn()}
        onContinue={vi.fn()}
        onBack={vi.fn()}
        {...props}
      />
    </ToastProvider>,
  );
}

describe('PhotoGroupingGrid skeleton', () => {
  it('renders one tile per photo across all groups', () => {
    renderGrid(makeStateWithPhotos(3));
    const tiles = screen.getAllByRole('img', { name: /Foto \d+/i });
    expect(tiles).toHaveLength(3);
  });

  it('renders an "Add more" tile when total photos < effectiveMax', () => {
    renderGrid(makeStateWithPhotos(2), { effectiveMax: 20 });
    expect(screen.getByLabelText(/Weitere Fotos hinzufügen/i)).toBeDefined();
  });

  it('hides the "Add more" tile when total photos === effectiveMax', () => {
    renderGrid(makeStateWithPhotos(3), { effectiveMax: 3 });
    expect(screen.queryByLabelText(/Weitere Fotos hinzufügen/i)).toBeNull();
  });

  it('renders Back and Continue buttons', () => {
    renderGrid(makeStateWithPhotos(1));
    expect(screen.getByRole('button', { name: /zurück/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Weiter$/ })).toBeDefined();
  });

  it('disables Continue when there are no groups', () => {
    renderGrid(initialState);
    const cont = screen.getByRole('button', { name: /^Weiter$/ }) as HTMLButtonElement;
    expect(cont.disabled).toBe(true);
  });

  it('does not render the old JOIN/SPLIT gap buttons anywhere', () => {
    renderGrid(makeGroupedState([2, 2]));
    expect(screen.queryAllByRole('button', { name: /Kiste verbinden|Kiste teilen/ })).toHaveLength(0);
  });
});

describe('PhotoGroupingGrid header', () => {
  it('shows the "One bin per stack" title with one photo', () => {
    renderGrid(makeStateWithPhotos(1));
    expect(screen.getByRole('heading', { name: /Eine Kiste pro Stapel/i })).toBeDefined();
  });

  it('shows the "One bin per stack" title with multiple photos', () => {
    renderGrid(makeStateWithPhotos(3));
    expect(screen.getByRole('heading', { name: /Eine Kiste pro Stapel/i })).toBeDefined();
  });

  it('shows the drag-to-stack subhead when N > 1', () => {
    renderGrid(makeStateWithPhotos(2));
    expect(
      screen.getByText(/Ziehe Fotos aufeinander, um sie in derselben Kiste abzulegen/i),
    ).toBeDefined();
  });

  it('shows the add-more-photos subhead when N === 1', () => {
    renderGrid(makeStateWithPhotos(1));
    expect(
      screen.getByText(/Füge weitere Fotos hinzu, um mehrere Kisten auf einmal zu erstellen/i),
    ).toBeDefined();
  });
});

describe('PhotoGroupingGrid accessibility', () => {
  it('gives each bin an aria-label with count (singular)', () => {
    renderGrid(makeStateWithPhotos(3));
    expect(screen.getByRole('group', { name: 'Kiste 1, 1 Foto' })).toBeDefined();
    expect(screen.getByRole('group', { name: 'Kiste 2, 1 Foto' })).toBeDefined();
    expect(screen.getByRole('group', { name: 'Kiste 3, 1 Foto' })).toBeDefined();
  });

  it('multi-photo bin aria-label uses plural form with count', () => {
    renderGrid(makeGroupedState([3]));
    expect(screen.getByRole('group', { name: 'Kiste 1, 3 Fotos' })).toBeDefined();
  });

  it('each top photo tile has role=button with a descriptive aria-label', () => {
    renderGrid(makeStateWithPhotos(2));
    expect(
      screen.getByRole('button', { name: /Foto 1 — zum Gruppieren auf ein anderes Foto ziehen/i }),
    ).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Foto 2 — zum Gruppieren auf ein anderes Foto ziehen/i }),
    ).toBeDefined();
  });

  it('only the top photo of a stacked bin is keyboard-focusable', () => {
    renderGrid(makeGroupedState([3]));
    const tiles = screen.getAllByRole('button', { name: /Foto \d+ — zum Gruppieren/i });
    const focusable = tiles.filter((el) => (el as HTMLElement).tabIndex === 0);
    expect(focusable).toHaveLength(1);
  });
});

describe('PhotoGroupingGrid undo toast', () => {
  it('shows an undo toast when lastToggle has been set', async () => {
    const state: BulkAddState = {
      ...makeStateWithPhotos(2),
      lastToggle: { snapshot: [], verb: 'Joined' as const },
    };
    renderGrid(state, { dispatch: vi.fn() });
    expect(await screen.findByText(/Zusammengeführt/)).toBeDefined();
    expect(screen.getByRole('button', { name: /Rückgängig/i })).toBeDefined();
  });

  it('clicking the undo button dispatches UNDO_LAST_TOGGLE', async () => {
    const dispatch = vi.fn();
    const state: BulkAddState = {
      ...makeStateWithPhotos(2),
      lastToggle: { snapshot: [], verb: 'Split' as const },
    };
    renderGrid(state, { dispatch });
    fireEvent.click(await screen.findByRole('button', { name: /Rückgängig/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'UNDO_LAST_TOGGLE' });
  });
});

describe('PhotoGroupingGrid photo management', () => {
  it('clicking the X on a photo dispatches REMOVE_PHOTO with that photoId', () => {
    const dispatch = vi.fn();
    const p = createPhoto(makeFile('a.jpg'));
    const state: BulkAddState = {
      ...initialState,
      groups: [createGroupFromPhoto(p, null)],
    };
    renderGrid(state, { dispatch });
    fireEvent.click(screen.getByLabelText('Foto 1 entfernen'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'REMOVE_PHOTO', photoId: p.id });
  });

  it('clicking add-more triggers fileInputRef.click()', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    renderGrid(makeStateWithPhotos(1));
    fireEvent.click(screen.getByLabelText('Weitere Fotos hinzufügen'));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});

describe('PhotoGroupingGrid keyboard move mode', () => {
  it('pressing Enter on a photo surfaces an in-progress move announcement', () => {
    renderGrid(makeStateWithPhotos(2));
    const photo1 = screen.getByRole('button', { name: /Foto 1 — zum Gruppieren/i });
    fireEvent.keyDown(photo1, { key: 'Enter' });
    const mentions = screen.getAllByText(/Foto 1 wird verschoben/i);
    // One visible header hint + one aria-live region announcement
    expect(mentions.length).toBeGreaterThanOrEqual(2);
  });

  it('pressing Enter on a photo in another bin dispatches MOVE_PHOTO_TO_GROUP', () => {
    const dispatch = vi.fn();
    const state = makeStateWithPhotos(2);
    const sourcePhotoId = state.groups[0].photos[0].id;
    const targetGroupId = state.groups[1].id;
    renderGrid(state, { dispatch });
    const photo1 = screen.getByRole('button', { name: /Foto 1 — zum Gruppieren/i });
    const photo2 = screen.getByRole('button', { name: /Foto 2 — zum Gruppieren/i });
    fireEvent.keyDown(photo1, { key: 'Enter' });
    fireEvent.keyDown(photo2, { key: 'Enter' });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'MOVE_PHOTO_TO_GROUP',
      photoId: sourcePhotoId,
      targetGroupId,
    });
  });

  it('pressing Escape exits move mode', () => {
    renderGrid(makeStateWithPhotos(2));
    const photo1 = screen.getByRole('button', { name: /Foto 1 — zum Gruppieren/i });
    fireEvent.keyDown(photo1, { key: 'Enter' });
    expect(screen.getAllByText(/Foto 1 wird verschoben/i).length).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryAllByText(/Foto 1 wird verschoben/i)).toHaveLength(0);
  });

  it('does not show the "new bin" split button when source is a single-photo bin', () => {
    renderGrid(makeStateWithPhotos(2));
    const photo1 = screen.getByRole('button', { name: /Foto 1 — zum Gruppieren/i });
    fireEvent.keyDown(photo1, { key: 'Enter' });
    expect(screen.queryByRole('button', { name: /Foto 1 in eine neue Kiste verschieben/i })).toBeNull();
  });

  it('shows the "new bin" split button when source is a multi-photo bin', () => {
    renderGrid(makeGroupedState([2]));
    const stackedTop = screen.getByRole('button', { name: /Foto 2 — zum Gruppieren/i });
    fireEvent.keyDown(stackedTop, { key: 'Enter' });
    expect(
      screen.getByRole('button', { name: /Foto 2 in eine neue Kiste verschieben/i }),
    ).toBeDefined();
  });
});
