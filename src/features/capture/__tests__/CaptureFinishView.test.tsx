import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptureFinishView } from '../CaptureFinishView';

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste',
    bins: 'Kisten',
    Bin: 'Kiste',
    Bins: 'Kisten',
    location: 'Standort',
    locations: 'Standorte',
    Location: 'Standort',
    Locations: 'Standorte',
    area: 'Bereich',
    areas: 'Bereiche',
    Area: 'Bereich',
    Areas: 'Bereiche',
  }),
}));

vi.mock('@/features/areas/AreaPicker', () => ({
  AreaPicker: () => <button type="button">Kein Bereich</button>,
}));

vi.mock('@/features/photos/PhotoDescription', () => ({
  PhotoDescription: ({
    id,
    value,
    onChange,
    placeholder,
  }: {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
  }) => (
    <div>
      <label htmlFor={id}>Inhalt beschreiben (optional)</label>
      <textarea
        id={id}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  ),
}));

type FakeVisualViewport = EventTarget & {
  height: number;
  width: number;
  offsetTop: number;
  offsetLeft: number;
};

const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');

function setWindowSize(height: number, width: number) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

function setVisualViewport(frame: {
  height: number;
  width: number;
  offsetTop?: number;
  offsetLeft?: number;
}) {
  const viewport = Object.assign(new EventTarget(), {
    height: frame.height,
    width: frame.width,
    offsetTop: frame.offsetTop ?? 0,
    offsetLeft: frame.offsetLeft ?? 0,
  }) as FakeVisualViewport;
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  return viewport;
}

function rect(top: number, bottom: number, height = bottom - top): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    bottom,
    height,
    left: 0,
    right: 390,
    width: 390,
    toJSON: () => ({}),
  } as DOMRect;
}

function renderFinish() {
  const props = {
    photos: [
      {
        id: 'p1',
        blob: new Blob(['image'], { type: 'image/jpeg' }),
        thumbnailUrl: 'blob:p1',
        status: 'uploaded' as const,
      },
    ],
    description: '',
    onDescriptionChange: vi.fn(),
    onVoiceBusyChange: vi.fn(),
    canRecord: false,
    loading: false,
    busy: false,
    canSave: true,
    aiConfigured: false,
    remaining: 4,
    locationId: 'loc-1',
    areaId: null,
    areas: [],
    onAreaChange: vi.fn(),
    onBack: vi.fn(),
    onClose: vi.fn(),
    onGallery: vi.fn(),
    onAddAnother: vi.fn(),
    onMoreOptions: vi.fn(),
    onSave: vi.fn(),
    onSaveAndNext: vi.fn(),
    onViewPhoto: vi.fn(),
    onDeletePhoto: vi.fn(),
  };
  return { ...render(<CaptureFinishView {...props} />), props };
}

beforeEach(() => {
  setWindowSize(800, 390);
  setVisualViewport({ height: 800, width: 390 });
});

afterEach(() => {
  if (originalVisualViewport) Object.defineProperty(window, 'visualViewport', originalVisualViewport);
  else Reflect.deleteProperty(window, 'visualViewport');
  if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight);
  if (originalInnerWidth) Object.defineProperty(window, 'innerWidth', originalInnerWidth);
});

describe('CaptureFinishView mobile layout', () => {
  it('places a flexible swipe gallery above the anchored controls inside the scroll area', () => {
    const { container } = renderFinish();
    const root = container.querySelector('.capture-finish') as HTMLElement;
    const header = within(root).getByRole('banner');
    const scroller = container.querySelector('.capture-finish__scroll') as HTMLElement;
    const gallery = container.querySelector('.capture-finish__gallery') as HTMLElement;
    const controls = container.querySelector('.capture-finish__controls') as HTMLElement;

    expect(root.firstElementChild).toBe(header);
    expect(header.contains(scroller)).toBe(false);
    expect(scroller.className).toContain('overflow-y-auto');
    expect(scroller.className).toContain('flex-col');
    expect(scroller.contains(gallery)).toBe(true);
    expect(scroller.contains(controls)).toBe(true);
    expect(gallery.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(controls.contains(gallery)).toBe(false);
    expect(controls.className).toContain('mt-auto');
    expect(controls.className).toContain('shrink-0');

    expect(within(gallery).getByRole('button', { name: 'Foto 1 ansehen' })).toBeTruthy();
    expect(within(gallery).getByRole('button', { name: 'Foto 1 löschen' })).toBeTruthy();
    expect(within(controls).getByRole('textbox', { name: 'Inhalt beschreiben (optional)' })).toBeTruthy();
    expect(within(controls).getByRole('button', { name: 'Weitere Optionen' })).toBeTruthy();
    expect(within(controls).getByRole('button', { name: 'Speichern' })).toBeTruthy();
    expect(within(controls).getByRole('button', { name: 'Speichern und nächste Kiste' })).toBeTruthy();
  });

  it('tracks the visual viewport when the keyboard opens and closes', () => {
    const { container } = renderFinish();
    const root = container.querySelector('.capture-finish') as HTMLElement;
    const viewport = window.visualViewport as FakeVisualViewport;

    expect(root.style.height).toBe('800px');
    expect(root.style.top).toBe('0px');
    expect(root.dataset.keyboardOpen).toBe('false');

    act(() => {
      viewport.height = 420;
      viewport.offsetTop = 80;
      window.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('resize'));
    });

    expect(root.style.height).toBe('420px');
    expect(root.style.top).toBe('80px');
    expect(root.style.width).toBe('390px');
    expect(root.dataset.keyboardOpen).toBe('true');

    act(() => {
      viewport.height = 800;
      viewport.offsetTop = 0;
      viewport.dispatchEvent(new Event('resize'));
    });

    expect(root.style.height).toBe('800px');
    expect(root.style.top).toBe('0px');
    expect(root.dataset.keyboardOpen).toBe('false');
  });

  it('reveals the focused description field after keyboard resizing without moving the panel twice', async () => {
    const { container } = renderFinish();
    const root = container.querySelector('.capture-finish') as HTMLElement;
    const scroller = container.querySelector('.capture-finish__scroll') as HTMLElement;
    const field = screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' });
    const viewport = window.visualViewport as FakeVisualViewport;

    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(rect(60, 400));
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue(rect(340, 420));

    act(() => {
      field.focus();
    });

    // Updates immediately, without a trailing settle timer.
    expect(scroller.scrollTop).toBe(28);
    expect(root.style.top).toBe('0px');

    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(rect(60, 280));
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue(rect(300, 380));

    act(() => {
      viewport.height = 420;
      viewport.offsetTop = 24;
      viewport.dispatchEvent(new Event('resize'));
    });

    expect(scroller.scrollTop).toBe(28 + 108);
    expect(root.style.height).toBe('420px');
    expect(root.style.top).toBe('24px');
  });

  it('keeps a tall focused field stably top-aligned without oscillating', () => {
    const { container } = renderFinish();
    const scroller = container.querySelector('.capture-finish__scroll') as HTMLElement;
    const field = screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' });

    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(rect(60, 280));
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue(rect(70, 450, 380));

    act(() => {
      field.focus();
    });

    // Field is taller than the scroller: align its top once (70 -> 68), not to the bottom.
    expect(scroller.scrollTop).toBe(2);
  });

  it('keeps save actions reachable and does not prevent scrolling on small viewports', () => {
    const { container } = renderFinish();
    const scroller = container.querySelector('.capture-finish__scroll') as HTMLElement;
    const save = screen.getByRole('button', { name: 'Speichern' });

    expect(scroller.contains(save)).toBe(true);
    expect(scroller.className).toContain('capture-finish__scroll');
    expect(scroller.className).toContain('overflow-y-auto');
  });
});
